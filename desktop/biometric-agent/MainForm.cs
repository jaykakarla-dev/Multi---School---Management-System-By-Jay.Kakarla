using System.Text.Json;
using System.Drawing;
using System.Windows.Forms;

namespace MultiSchoolBiometricAgent;

public class MainForm : Form
{
    private readonly TextBox _serverUrlBox = new() { Text = Environment.GetEnvironmentVariable("ERP_API_URL") ?? "http://127.0.0.1:4000", Width = 240 };
    private readonly TextBox _deviceKeyBox = new() { UseSystemPasswordChar = true, Width = 220 };
    private readonly CheckBox _autoSyncCheck = new() { Text = "Retry queue (30s)", Checked = false, AutoSize = true };
    private readonly ListView _devicesList = new() { Dock = DockStyle.Fill, View = View.Details, FullRowSelect = true, MultiSelect = false, HideSelection = false, BorderStyle = BorderStyle.None };
    private readonly ListBox _logsList = new() { Dock = DockStyle.Fill, BorderStyle = BorderStyle.None, HorizontalScrollbar = true, IntegralHeight = false };
    private readonly Label _statusLabel = new() { Text = "Ready", AutoSize = true, ForeColor = Color.DarkGreen };
    private readonly System.Windows.Forms.Timer _syncTimer = new() { Interval = 30000 };
    private List<BiometricDeviceEntry> _devices = new();

    public MainForm()
    {
        Text = "Multi-School ERP — Biometric Agent V3.7.0 (ZKTeco ADMS)";
        AutoScaleMode = AutoScaleMode.Dpi;
        Size = new Size(980, 720);
        MinimumSize = new Size(720, 560);
        StartPosition = FormStartPosition.CenterScreen;
        Font = new Font("Segoe UI", 9.5f);

        _deviceKeyBox.Text = SyncEngine.ResolveEnvDeviceKey();
        _devices = SyncEngine.LoadDevices();

        bool dark = Application.SystemColorMode == SystemColorMode.Dark;
        Color green = dark ? Color.FromArgb(255,177,183) : Color.FromArgb(8,112,85);
        Color hero = dark ? Color.FromArgb(65,45,55) : Color.FromArgb(19,77,61);
        Color surface = dark ? Color.FromArgb(32,38,44) : Color.White;
        Color ink = dark ? Color.FromArgb(242,244,244) : Color.FromArgb(21,36,31);
        Color muted = dark ? Color.FromArgb(185,199,205) : Color.FromArgb(80,100,91);
        Color line = dark ? Color.FromArgb(62,72,81) : Color.FromArgb(215,226,220);
        BackColor = dark ? Color.FromArgb(23,28,33) : Color.FromArgb(244,247,246);
        ForeColor = ink; _statusLabel.ForeColor = green;
        foreach (Control control in new Control[]{ _serverUrlBox, _deviceKeyBox, _devicesList, _logsList }) {
            control.BackColor = surface; control.ForeColor = ink;
        }
        var page = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, RowCount = 6, Padding = new Padding(16), AutoScroll = true };
        page.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
        for (int row = 0; row < 6; row++)
            page.RowStyles.Add(row == 3 || row == 4 ? new RowStyle(SizeType.Percent, row == 3 ? 53 : 47) : new RowStyle(SizeType.AutoSize));

        var banner = new FlowLayoutPanel { Dock = DockStyle.Fill, FlowDirection = FlowDirection.TopDown,
            AutoSize = true, WrapContents = false, Padding = new Padding(16, 10, 16, 12), BackColor = hero };
        banner.Controls.Add(new Label { Text = "Campus Atlas", AutoSize = true, ForeColor = Color.Honeydew });
        banner.Controls.Add(new Label { Text = "Attendance station", AutoSize = true, ForeColor = Color.White,
            Font = new Font("Segoe UI", 19, FontStyle.Bold) });
        page.Controls.Add(banner, 0, 0);

        var connection = new TableLayoutPanel { Dock = DockStyle.Fill, AutoSize = true, ColumnCount = 2,
            Padding = new Padding(12, 8, 12, 10), BackColor = surface };
        connection.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 52));
        connection.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 48));
        connection.Controls.Add(new Label { Text = "School server", AutoSize = true }, 0, 0);
        connection.Controls.Add(new Label { Text = "School device key", AutoSize = true }, 1, 0);
        _serverUrlBox.Dock = _deviceKeyBox.Dock = DockStyle.Fill;
        _serverUrlBox.AccessibleName = "School server"; _deviceKeyBox.AccessibleName = "School device key";
        connection.Controls.Add(_serverUrlBox, 0, 1); connection.Controls.Add(_deviceKeyBox, 1, 1);
        var keyHelp = new LinkLabel { Text = "Where do I get a key?", AutoSize = true, LinkColor = green };
        keyHelp.LinkClicked += (_, _) => MessageBox.Show(this,
            "Open SaaS Admin → Installation keys → Windows biometric agent key. Issue a key for the school and paste it here.",
            "Connect this Windows agent", MessageBoxButtons.OK, MessageBoxIcon.Information);
        connection.Controls.Add(_autoSyncCheck, 0, 2); connection.Controls.Add(keyHelp, 1, 2);
        page.Controls.Add(connection, 0, 1);

        var actions = new FlowLayoutPanel { Dock = DockStyle.Fill, AutoSize = true, WrapContents = true, Padding = new Padding(0,4,0,4) };
        Button ActionButton(string title, bool primary = false) {
            var button = new Button { Text = title, AutoSize = true, Padding = new Padding(10,4,10,4),
                FlatStyle = FlatStyle.Flat, BackColor = primary ? green : surface, ForeColor = primary ? (dark ? Color.FromArgb(56,24,31) : Color.White) : green };
            button.FlatAppearance.BorderColor = primary ? green : line;
            actions.Controls.Add(button); return button;
        }
        ActionButton("Import punches…", true).Click += async (_, _) => await RunOperationAsync(true);
        ActionButton("Import device registry…").Click += (_, _) => ImportDevices();
        ActionButton("Replay offline queue").Click += async (_, _) => await RunOperationAsync(false);
        page.Controls.Add(actions, 0, 2);

        Panel Section(string title, Control content) {
            var panel = new Panel { Dock = DockStyle.Fill, Padding = new Padding(12,8,12,8), BackColor = surface, MinimumSize = new Size(0,80) };
            var label = new Label { Text = title, Dock = DockStyle.Top, Height = 27, ForeColor = green, Font = new Font(Font, FontStyle.Bold) };
            content.AccessibleName = title;
            panel.Controls.Add(content); panel.Controls.Add(label); return panel;
        }
        foreach (var column in new (string Name, int Width)[] {("Terminal",175),("Status",80),("Location",170),("Serial number",150),("Address",160)})
            _devicesList.Columns.Add(column.Name, column.Width);
        page.Controls.Add(Section("Registered terminals", _devicesList), 0, 3);
        page.Controls.Add(Section("Sync activity", _logsList), 0, 4);
        var footer = new TableLayoutPanel { Dock = DockStyle.Fill, AutoSize = true, ColumnCount = 2, Padding = new Padding(0,4,0,0) };
        footer.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
        footer.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
        footer.Controls.Add(_statusLabel, 0, 0);
        var credit = typeof(MainForm).Assembly.GetCustomAttributes(typeof(System.Reflection.AssemblyCopyrightAttribute), false)
            .OfType<System.Reflection.AssemblyCopyrightAttribute>().Single().Copyright;
        footer.Controls.Add(new Label { Text = credit, AutoSize = true, ForeColor = muted }, 1, 0);
        page.Controls.Add(footer, 0, 5); Controls.Add(page);

        RefreshDeviceList();
        AppendLog($"Loaded {_devices.Count} biometric terminal(s) from {Path.GetFileName(SyncEngine.ResolveConfigPath())}");

        _syncTimer.Tick += async (_, _) =>
        {
            if (_autoSyncCheck.Checked) await RunOperationAsync(false);
        };
        _syncTimer.Start();
    }

    private void RefreshDeviceList()
    {
        _devicesList.Items.Clear();
        foreach (var d in _devices)
        {
            _devicesList.Items.Add(new ListViewItem(new[] { d.deviceCode, d.enabled ? "Enabled" : "Disabled", d.location, d.serialNumber, $"{d.ipAddress}:{d.port}" }));
        }
    }

    private bool _busy;
    private void ImportDevices()
    {
        using var dialog = new OpenFileDialog { Filter = "Device registry (*.json)|*.json" };
        if (dialog.ShowDialog() != DialogResult.OK) return;
        try
        {
            var registry = JsonSerializer.Deserialize<DevicesConfigRoot>(File.ReadAllText(dialog.FileName));
            if (registry == null || registry.biometricDevices.Count == 0 ||
                registry.biometricDevices.Any(d => string.IsNullOrWhiteSpace(d.deviceCode) || string.IsNullOrWhiteSpace(d.serialNumber)))
                throw new InvalidDataException("Select a school device registry with device codes and serial numbers.");
            var merged = _devices.Concat(registry.biometricDevices).GroupBy(d => d.deviceCode).Select(g => g.Last()).ToList();
            SyncEngine.SaveDevices(merged); _devices = merged; RefreshDeviceList();
            AppendLog("School device registry imported.");
        }
        catch (Exception error) { AppendLog(error.Message); }
    }

    private async Task RunOperationAsync(bool import)
    {
        if (_busy) return;
        _busy = true;
        try
        {
            var origin = SyncEngine.ServerOrigin(_serverUrlBox.Text);
            if (!import) { AppendLog(await SyncEngine.ReplayOfflineQueueAsync(origin, _deviceKeyBox.Text)); return; }
            int index = _devicesList.SelectedIndices.Count == 0 ? -1 : _devicesList.SelectedIndices[0];
            if (index < 0 || !_devices[index].enabled) throw new InvalidOperationException("Select an enabled terminal first.");
            using var dialog = new OpenFileDialog { Filter = "Attendance records (*.json)|*.json" };
            if (dialog.ShowDialog() != DialogResult.OK) return;
            var records = JsonSerializer.Deserialize<List<PunchRecord>>(File.ReadAllText(dialog.FileName));
            if (records == null || records.Count == 0 || records.Any(r => string.IsNullOrWhiteSpace(r.biometricUid) || !DateTime.TryParse(r.punchTime, out _)))
                throw new InvalidDataException("Each attendance record needs a biometricUid and punchTime.");
            var (ok, message) = await SyncEngine.SyncBatchAsync(origin, _deviceKeyBox.Text, _devices[index], records);
            _statusLabel.Text = ok ? "Attendance records sent" : "Check sync log"; AppendLog(message);
        }
        catch (Exception error) { AppendLog(error.Message); }
        finally { _busy = false; }
    }

    private void AppendLog(string message)
    {
        _logsList.Items.Insert(0, $"[{DateTime.Now:HH:mm:ss}] {message}");
    }
}
