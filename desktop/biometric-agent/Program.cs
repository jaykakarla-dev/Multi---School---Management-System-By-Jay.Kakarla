using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace MultiSchoolBiometricAgent;

public class BiometricDeviceEntry
{
    public string deviceCode { get; set; } = "ZK-GATE-MAIN-01";
    public string serialNumber { get; set; } = "DEMO-TERMINAL-1";
    public string name { get; set; } = "Main Gate ZKTeco ProFace X";
    public string vendor { get; set; } = "ZKTeco";
    public string protocol { get; set; } = "ADMS";
    public string ipAddress { get; set; } = "192.0.2.10";
    public int port { get; set; } = 4370;
    public string schoolCode { get; set; } = "HORIZON";
    public string location { get; set; } = "North Campus Main Gate";
    public int autoSyncSeconds { get; set; } = 30;
    public bool offlineBufferEnabled { get; set; } = true;
    public bool enabled { get; set; } = true;
}

public class DevicesConfigRoot
{
    public List<BiometricDeviceEntry> biometricDevices { get; set; } = new();
    public List<JsonElement> gpsDevices { get; set; } = new();
}

public class PunchRecord
{
    public string biometricUid { get; set; } = "";
    public string punchTime { get; set; } = "";
    public string verifyMode { get; set; } = "Fingerprint";
    public string punchState { get; set; } = "Check-In";
}

public static class SyncEngine
{
    private static readonly HttpClient Http = new(new HttpClientHandler { AllowAutoRedirect = false }) { Timeout = TimeSpan.FromSeconds(10) };

    public static string ResolveConfigPath()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        for (int i = 0; i < 6 && dir != null; i++)
        {
            var candidate = Path.Combine(dir.FullName, "config", "devices.json");
            if (File.Exists(candidate)) return candidate;
            dir = dir.Parent;
        }
        return Path.Combine(AppContext.BaseDirectory, "devices.config.json");
    }

    public static string ResolveOfflineQueuePath(string serverUrl)
    {
        var origin = ServerOrigin(serverUrl);
        var folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MultiSchoolERP", "Biometric");
        Directory.CreateDirectory(folder);
        return Path.Combine(folder, ComputePayloadDigest(origin) + ".json");
    }

    public static string ServerOrigin(string address)
    {
        if (!Uri.TryCreate(address, UriKind.Absolute, out var uri) || !string.IsNullOrEmpty(uri.UserInfo) ||
            !(uri.Scheme == Uri.UriSchemeHttps || (uri.IsLoopback && uri.Scheme == Uri.UriSchemeHttp)))
            throw new ArgumentException("Enter the school HTTPS address or a local development server.");
        return uri.GetLeftPart(UriPartial.Authority);
    }

    public static async Task<bool> CheckConnection(string address)
    {
        using var response = await Http.GetAsync(ServerOrigin(address) + "/api/v1/health");
        if (!response.IsSuccessStatusCode) return false;
        using var data = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return data.RootElement.GetProperty("service").GetString() == "multi-school-erp" &&
            data.RootElement.GetProperty("database").GetProperty("connected").GetBoolean();
    }

    public static string ResolveEnvDeviceKey()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        for (int i = 0; i < 6 && dir != null; i++)
        {
            var envFile = Path.Combine(dir.FullName, ".env");
            if (File.Exists(envFile))
            {
                foreach (var line in File.ReadAllLines(envFile))
                {
                    if (line.StartsWith("DEVICE_INGEST_KEY=", StringComparison.Ordinal))
                    {
                        return line.Substring("DEVICE_INGEST_KEY=".Length).Trim();
                    }
                }
            }
            dir = dir.Parent;
        }
        return Environment.GetEnvironmentVariable("DEVICE_INGEST_KEY") ?? "";
    }

    public static List<BiometricDeviceEntry> LoadDevices()
    {
        var path = ResolveConfigPath();
        if (!File.Exists(path))
        {
            return new List<BiometricDeviceEntry>();
        }
        var root = JsonSerializer.Deserialize<DevicesConfigRoot>(File.ReadAllText(path));
        return root?.biometricDevices ?? new List<BiometricDeviceEntry>();
    }

    public static void SaveDevices(List<BiometricDeviceEntry> devices)
    {
        var path = ResolveConfigPath();
        DevicesConfigRoot root = File.Exists(path)
            ? (JsonSerializer.Deserialize<DevicesConfigRoot>(File.ReadAllText(path)) ?? new DevicesConfigRoot())
            : new DevicesConfigRoot();
        root.biometricDevices = devices;
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        File.WriteAllText(path, JsonSerializer.Serialize(root, new JsonSerializerOptions { WriteIndented = true }));
    }

    public static string ComputePayloadDigest(object payload)
    {
        var bytes = Encoding.UTF8.GetBytes(JsonSerializer.Serialize(payload));
        return Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
    }

    public static async Task<(bool ok, string message)> SyncBatchAsync(
        string serverUrl,
        string deviceKey,
        BiometricDeviceEntry device,
        List<PunchRecord> punches,
        string mode = "exe_agent")
    {
        serverUrl = ServerOrigin(serverUrl);
        var payload = new
        {
            deviceCode = device.deviceCode,
            serialNumber = device.serialNumber,
            syncedMode = mode,
            punches
        };

        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Post, $"{serverUrl.TrimEnd('/')}/api/v1/biometric/agent-sync");
            if (!string.IsNullOrWhiteSpace(deviceKey))
            {
                req.Headers.Add("X-Device-Key", deviceKey);
            }
            req.Headers.Add("X-Payload-Sha256", ComputePayloadDigest(payload));
            req.Content = JsonContent.Create(payload);

            using var resp = await Http.SendAsync(req);
            var body = await resp.Content.ReadAsStringAsync();
            if (resp.IsSuccessStatusCode)
            {
                return (true, $"Synced {punches.Count} log(s) to {device.deviceCode}: {body}");
            }
            return (false, $"HTTP {(int)resp.StatusCode}: {body}");
        }
        catch (Exception ex)
        {
            if (device.offlineBufferEnabled && mode != "offline_replay")
            {
                EnqueueOffline(serverUrl, device, punches);
                return (false, $"Offline mode: buffered {punches.Count} punch(es) locally ({ex.Message})");
            }
            return (false, ex.Message);
        }
    }

    public static void EnqueueOffline(string serverUrl, BiometricDeviceEntry device, List<PunchRecord> punches)
    {
        var qPath = ResolveOfflineQueuePath(serverUrl);
        var existing = File.Exists(qPath)
            ? (JsonSerializer.Deserialize<List<OfflineQueueItem>>(File.ReadAllText(qPath)) ?? new List<OfflineQueueItem>())
            : new List<OfflineQueueItem>();
        existing.Add(new OfflineQueueItem { Device = device, Punches = punches });
        SaveQueue(qPath, JsonSerializer.Serialize(existing, new JsonSerializerOptions { WriteIndented = true }));
    }

    public static async Task<string> ReplayOfflineQueueAsync(string serverUrl, string deviceKey)
    {
        var qPath = ResolveOfflineQueuePath(serverUrl);
        if (!File.Exists(qPath)) return "Offline queue empty.";
        var items = JsonSerializer.Deserialize<List<OfflineQueueItem>>(File.ReadAllText(qPath)) ?? new();
        if (items.Count == 0) return "Offline queue empty.";

        var remaining = new List<OfflineQueueItem>();
        int replayed = 0;
        foreach (var item in items)
        {
            var (ok, _) = await SyncBatchAsync(serverUrl, deviceKey, item.Device, item.Punches, "offline_replay");
            if (ok) replayed += item.Punches.Count;
            else remaining.Add(item);
        }

        SaveQueue(qPath, JsonSerializer.Serialize(remaining, new JsonSerializerOptions { WriteIndented = true }));
        return $"Replayed {replayed} buffered punches. Remaining offline: {remaining.Count}";
    }

    private static void SaveQueue(string path, string json)
    {
        var tmp = path + ".tmp";
        File.WriteAllText(tmp, json);
        File.Move(tmp, path, true);
    }

    public class OfflineQueueItem
    {
        public BiometricDeviceEntry Device { get; set; } = new();
        public List<PunchRecord> Punches { get; set; } = new();
    }
}

internal static class Program
{
    [STAThread]
    static int Main(string[] args)
    {
        if (args.Contains("--check-connection") || args.Contains("--sync-once"))
        {
            var url = Environment.GetEnvironmentVariable("ERP_API_URL") ?? "http://127.0.0.1:4000";
            try
            {
                if (!SyncEngine.CheckConnection(url).GetAwaiter().GetResult()) return 1;
                if (args.Contains("--sync-once")) Console.WriteLine(SyncEngine.ReplayOfflineQueueAsync(url, SyncEngine.ResolveEnvDeviceKey()).GetAwaiter().GetResult());
                return 0;
            }
            catch (Exception error) { Console.Error.WriteLine(error.Message); return 1; }
        }

        ApplicationConfiguration.Initialize();
        Application.SetColorMode(SystemColorMode.System);
        Application.Run(new MainForm());
        return 0;
    }
}
