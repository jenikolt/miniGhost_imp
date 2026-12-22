#!/usr/bin/env python
"""Raw-socket client for the running Blender MCP addon (127.0.0.1:9876)."""
import json, os, socket, sys, time
HOST, PORT = "127.0.0.1", 9876
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
LOG = os.path.join(ROOT, "tools", "blender", "last_result.json")

def send(cmd, timeout=600.0):
    s = socket.create_connection((HOST, PORT), timeout=15)
    s.settimeout(timeout)
    s.sendall(json.dumps(cmd).encode("utf-8"))
    buf = b""
    while True:
        try:
            chunk = s.recv(65536)
        except socket.timeout:
            s.close()
            return {"status": "error", "message": "socket timeout waiting for reply"}
        if not chunk:
            break
        buf += chunk
        try:
            return json.loads(buf.decode("utf-8"))
        except json.JSONDecodeError:
            continue
    s.close()
    return {"status": "error", "message": "connection closed: " + buf.decode("utf-8", "replace")}

WRAPPER = r"""
import traceback, json, sys, os
__result = {"ok": True, "notes": []}
__glb = globals()
__glb.update({"bpy": bpy, "OUT": __result, "notes": __result["notes"], "__file__": r"%(script)s"})
try:
    __code = open(r"%(script)s", "r", encoding="utf-8").read()
    exec(compile(__code, r"%(script)s", "exec"), __glb)
except Exception:
    __result["ok"] = False
    __result["error"] = traceback.format_exc()
finally:
    try:
        with open(r"%(log)s", "w", encoding="utf-8") as __f:
            json.dump(__result, __f, indent=1, default=str)
    except Exception as __e:
        print("LOG WRITE FAILED", __e)
__result
"""

def run_script(script_path, log=LOG):
    code = WRAPPER % {"script": os.path.abspath(script_path), "log": os.path.abspath(log)}
    return send({"type": "execute_code", "params": {"code": code}})

if __name__ == "__main__":
    if len(sys.argv) >= 2 and sys.argv[1] == "exec":
        reply = run_script(sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else LOG)
        print(json.dumps(reply)[:4000])
        if os.path.exists(LOG):
            print(open(LOG, "r", encoding="utf-8").read()[:12000])
    else:
        print(__doc__)
