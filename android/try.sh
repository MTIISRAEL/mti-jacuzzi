#!/bin/bash
mkdir -p out; P=il.co.mti.tracking
adb install t.apk; adb logcat -c
adb shell am start -n $P/.MainActivity; sleep 25
adb exec-out screencap -p > out/1-start.png
adb shell uiautomator dump /sdcard/u.xml; adb pull /sdcard/u.xml out/ui.xml
XY=$(python3 - <<'X'
import re
s=open('out/ui.xml',encoding='utf8').read()
m=re.search(r'text="[^"]*Google[^"]*"[^>]*class="android.widget.Button"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',s) or re.search(r'text="[^"]*Google[^"]*"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',s)
print(*(((int(m[1])+int(m[3]))//2,(int(m[2])+int(m[4]))//2) if m else ('','')))
X
)
echo "button: $XY"; [ -n "$XY" ] && adb shell input tap $XY; sleep 12
adb exec-out screencap -p > out/2-signin.png
adb shell input keyevent BACK; sleep 3; adb shell am start -n $P/.MainActivity; sleep 4
adb shell svc wifi disable; adb shell svc data disable; adb shell am force-stop $P; adb shell am start -n $P/.MainActivity; sleep 12
adb exec-out screencap -p > out/3-offline.png
adb logcat -d | grep -E "$P|AndroidRuntime|chromium|GetCredential|GoogleSignIn" | tail -300 > out/log.txt
exit 0
