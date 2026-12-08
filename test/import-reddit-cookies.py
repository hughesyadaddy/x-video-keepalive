# Copies the x.com session cookies from the main Chrome profile into reddit-cookies.json next to
# this script (read by the harness, never printed). Needs the "Chrome Safe Storage" keychain
# password: macOS asks once.
import sqlite3, subprocess, json, hashlib, shutil, sys, os, tempfile
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.hazmat.primitives import hashes
src = os.path.expanduser('~/Library/Application Support/Google/Chrome/Default/Cookies')
tmp = tempfile.mkdtemp(); db = os.path.join(tmp, 'Cookies'); shutil.copy(src, db)
pw = subprocess.check_output(['security', 'find-generic-password', '-w', '-s', 'Chrome Safe Storage']).strip()
key = PBKDF2HMAC(hashes.SHA1(), 16, b'saltysalt', 1003).derive(pw)
def dec(blob, host):
    assert blob[:3] == b'v10'
    d = Cipher(algorithms.AES(key), modes.CBC(b' ' * 16)).decryptor()
    p = d.update(blob[3:]) + d.finalize(); p = p[:-p[-1]]
    # Chrome 130+ prefixes the plaintext with sha256(host_key)
    if p[:32] == hashlib.sha256(host.encode()).digest(): p = p[32:]
    return p.decode()
out = []
for host, name, enc, path, secure, http, exp, ss in sqlite3.connect(db).execute(
        "select host_key,name,encrypted_value,path,is_secure,is_httponly,expires_utc,samesite from cookies where host_key in ('reddit.com', '.reddit.com') or host_key like '%.reddit.com'"):
    c = {'name': name, 'value': dec(enc, host), 'domain': host, 'path': path, 'secure': bool(secure), 'httpOnly': bool(http)}
    if exp: c['expires'] = exp / 1e6 - 11644473600
    out.append(c)
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'reddit-cookies.json'), 'w'))
shutil.rmtree(tmp)
print('imported', len(out), 'reddit cookies:', ', '.join(sorted(c['name'] for c in out)))
