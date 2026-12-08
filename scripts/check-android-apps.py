"""Install the school's three downloaded debug APKs and check login on a selected local test emulator."""
import argparse
import hashlib
import os
import re
import subprocess
import tempfile
import time
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import quote
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]


def check(serial, fixture_port, screenshots=None):
    if not re.fullmatch(r"emulator-\d+", serial):
        raise ValueError("Select an Android test emulator.")
    adb = Path(os.environ.get("ANDROID_HOME", Path(os.environ["LOCALAPPDATA"]) / "Android/Sdk")) / "platform-tools/adb.exe"

    if screenshots:
        screenshots.mkdir(parents=True, exist_ok=True)

    def command(*args):
        result = subprocess.run([str(adb), "-s", serial, *args], capture_output=True, timeout=60)
        if result.returncode:
            raise RuntimeError("Android test command failed: " + args[0])
        return result.stdout

    def tree():
        command("shell","uiautomator","dump","/sdcard/window-school-qa.xml")
        return ET.fromstring(command("shell","cat","/sdcard/window-school-qa.xml"))

    def tap(node):
        left, top, right, bottom = map(int, re.findall(r"\d+",node.attrib["bounds"]))
        command("shell","input","tap",str((left+right)//2),str((top+bottom)//2))

    def wait_screen(test):
        for _ in range(9):
            root = tree()
            if test(root):
                return root
            time.sleep(.4)
        raise AssertionError("Expected app screen did not appear")

    def form(root):
        fields = root.findall(".//node[@class='android.widget.EditText']")
        return fields if len(fields) == 3 else []

    def sign_in(kind,role,website,expected):
        school = "http://127.0.0.1:5173/sites/"+website+"/downloads"
        command("shell","am","start","-a","android.intent.action.VIEW","-d","multischool-"+kind+"://connect?school="+quote(school,safe=""))
        root = wait_screen(form)
        address, email, password = form(root)
        assert address.get("text") == school
        account = {"parent":"parent@horizon.local","school_admin":"principal@horizon.local","driver":"driver@horizon.local"}[role]
        if fixture_port:
            env = {**os.environ, "NODE_ENV":"test"}
            secret = subprocess.check_output(["node","node_modules/tsx/dist/cli.mjs","--eval",
                "import {qaAccountPassword} from './src/security/seedCredentials.ts';process.stdout.write(qaAccountPassword(process.argv[1]))", account],
                cwd=ROOT / "backend", env=env, text=True)
        else:
            secret = os.environ["ERP_QA_" + role.upper() + "_PASSWORD"]
        tap(email)
        command("shell","input","text",account)
        command("shell","input","keyevent","61")  # Next editable field, including when the IME changes its bounds.
        command("shell","input","text",secret)
        # The IME may cover the action on compact displays or at large font sizes.
        if b"mInputShown=true" in command("shell","dumpsys","input_method"):
            command("shell","input","keyevent","4")
        submit=None
        for _ in range(4):
            root=tree()
            submit=root.find(".//node[@text='Sign in']")
            if submit is not None:
                break
            panel=root.find(".//node[@class='android.widget.ScrollView']")
            if panel is None:
                break
            left,top,right,bottom=map(int,re.findall(r"\d+",panel.get("bounds")))
            mid=(left+right)//2
            command("shell","input","swipe",str(mid),str(top+(bottom-top)*3//4),str(mid),str(top+(bottom-top)//4),"340")
        if submit is None:
            raise AssertionError("Login button unavailable")
        tap(submit)
        if kind=="family" and expected=="Your services":
            home=wait_screen(lambda r:r.find(".//node[@text='Services']") is not None)
            tap(home.find(".//node[@text='Services']"))
        wait_screen(lambda r:any(expected.casefold() in n.get("text","").casefold() for n in r.iter("node")))
        if expected!="another school":
            screen=tree()
            tap(screen.find(".//node[@text='Account']"))
            modal=wait_screen(lambda r:r.find(".//node[@text='Close']") is not None)
            tap(modal.find(".//node[@text='Close']"))
            screen=tree()
            tap(screen.find(".//node[@text='Home']"))
            if screenshots:
                wait_screen(lambda r:r.find(".//node[@text='Home']") is not None)
                (screenshots / (kind + '.png')).write_bytes(command('exec-out','screencap','-p'))
        print(kind,website,expected,flush=True)

    if fixture_port:
        import json
        fixture_url=f"http://127.0.0.1:{fixture_port}/qa-fixture"
        assert json.loads(urlopen(fixture_url).read())["isolated"] is True
    command("reverse","tcp:5173","tcp:"+str(fixture_port or 5173))
    command("shell","input","keyevent","224")
    command("shell","wm","dismiss-keyguard")
    with tempfile.TemporaryDirectory() as output:
        for slug in ["parent-student","staff-admin","driver-gps"]:
            data=urlopen("http://127.0.0.1:5173/api/v1/downloads/apk/"+slug,timeout=60).read()
            apk=Path(output)/(slug+".apk")
            apk.write_bytes(data)
            built=ROOT/"android"/(slug+"-app")/"build/outputs/apk/debug"/(slug+"-app-debug.apk")
            assert hashlib.sha256(data).digest()==hashlib.sha256(built.read_bytes()).digest()
            assert b"Success" in command("install","-r",str(apk))
        sign_in("family","parent","discovery-house","another school")
        sign_in("family","parent","edukids","Your services")
        sign_in("staff","school_admin","edukids","Daily attendance")
        sign_in("driver","driver","edukids","North Express")
        if fixture_port:
            from json import loads
            command("shell","pm","grant","com.multischoolerp.drivergps","android.permission.ACCESS_COARSE_LOCATION")
            command("shell","pm","grant","com.multischoolerp.drivergps","android.permission.ACCESS_FINE_LOCATION")
            command("shell","cmd","location","set-location-enabled","true")
            root=tree()
            start=root.find(".//node[@text='Start live sharing while open']")
            assert start is not None
            prior=loads(urlopen(fixture_url).read())["latestId"]
            tap(start)
            for _ in range(12):
                command("emu","geo","fix","73.8","18.55")
                time.sleep(1)
                report=loads(urlopen(fixture_url).read())
                if (report["latestId"]>prior and abs(float(report["latitude"])-18.55)<0.001
                        and abs(float(report["longitude"])-73.8)<0.001):
                    assert report["eta"] is None
                    break
            else:
                raise AssertionError("Emulator GPS sample did not reach the isolated test database")
            stop=tree().find(".//node[@text='Stop live sharing']")
            assert stop is not None
            tap(stop)
            print("Emulator GPS fix reached the isolated school database. Live sharing stopped.",flush=True)
    print("Verified three downloaded APKs, four school sign-ins and the driver's assigned route.")


if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("serial")
    parser.add_argument("--fixture-port",type=int)
    parser.add_argument("--screenshots",type=Path)
    args=parser.parse_args()
    check(args.serial,args.fixture_port,args.screenshots)
