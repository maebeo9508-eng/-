# PC 꾸러미: www/ 를 app/ 으로 넣고 안내글(README.txt)과 여는 파일을 함께 묶음.  python3 tests/tools/make_pczip.py <버전> [결과 폴더]
import os, sys, zipfile
root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
ver = sys.argv[1]
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(root, '.localtest', 'out')
os.makedirs(out, exist_ok=True)
name = os.path.join(out, f'현장도면-PC-{ver}.zip')
readme = open(os.path.join(root, 'tests', 'tools', 'pcpkg', 'README.txt'), encoding='utf-8').read().replace('\r\n', '\n').replace('{VER}', ver)
opener = '<!doctype html><meta charset="utf-8"><title>현장도면 열기</title><meta http-equiv="refresh" content="0; url=app/index.html"><p><a href="app/index.html">현장도면 열기</a></p>\n'
n = 0
with zipfile.ZipFile(name, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for base, dirs, files in os.walk(os.path.join(root, 'www')):
        dirs.sort()
        for f in sorted(files):
            full = os.path.join(base, f)
            z.write(full, os.path.join('app', os.path.relpath(full, os.path.join(root, 'www'))))
            n += 1
    z.writestr('README.txt', b'\xef\xbb\xbf' + readme.replace('\n', '\r\n').encode('utf-8'))   # 메모장에서 깨지지 않게 BOM + CRLF
    z.writestr('현장도면 열기.html', opener.encode('utf-8'))
print(f'{name} {n + 2} files {os.path.getsize(name) // 1024} KB')
