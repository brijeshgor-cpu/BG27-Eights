#!/usr/bin/env python3
"""Build index.html: one self-contained page from src/ (CSS and JS inlined), so the browser can
never mix an old page with new scripts. light-dark() is rewritten as variables with
prefers-color-scheme fallbacks, so colours work on iOS before 17.5."""
import re, pathlib
root = pathlib.Path(__file__).parent
src = root / 'src'
css = (src / 'styles.css').read_text()
pairs = []
def sub(m):
    pairs.append((m.group(1).strip(), m.group(2).strip()))
    return f'var(--ld{len(pairs)})'
css = re.sub(r'light-dark\(([^,()]+),([^,()]+)\)', sub, css)
L = ';'.join(f'--ld{i+1}:{a}' for i, (a, b) in enumerate(pairs))
D = ';'.join(f'--ld{i+1}:{b}' for i, (a, b) in enumerate(pairs))
css = (f':root{{{L}}}\n@media (prefers-color-scheme:dark){{:root{{{D}}}}}\n'
       f':root[data-theme=light]{{{L}}}\n:root[data-theme=dark]{{{D}}}\n') + css
assert 'light-dark' not in css, 'unconverted light-dark()'
guard = ("window.addEventListener('error',function(e){"
         "var f=String(e.filename||''),m=String(e.message||'');"
         # Errors from browser extensions or other origins arrive as a bare 'Script error.' with no file:
         # they aren't the game's, so don't block the page with them.
         "if(/^Script error/i.test(m)||(!f&&!e.lineno)||(f&&f.split(/[?#]/)[0]!==location.href.split(/[?#]/)[0]))return;"
         "var o=document.getElementById('oops');"
         "if(o){o.hidden=false;document.getElementById('oopsMsg').textContent=m+' (line '+e.lineno+')'}});")
js = guard + '\n' + (src / 'engine.js').read_text() + '\n' + (src / 'app.js').read_text()
html = (src / 'index.html').read_text()
html = html.replace('<!-- @css -->', '<style>\n' + css + '</style>')
html = html.replace('<!-- @js -->', '<script>\n' + js.replace('</script', '<\\/script') + '</script>')
(root / 'index.html').write_text(html)
import hashlib
ver = hashlib.sha256(html.encode()).hexdigest()[:10]
(root / 'sw.js').write_text((src / 'sw.js').read_text().replace('@version', ver))
# Copies at the old addresses, for browsers still holding an older index.html that links to them.
(root / 'styles.css').write_text(css)
(root / 'engine.js').write_text((src / 'engine.js').read_text())
(root / 'app.js').write_text((src / 'app.js').read_text())
print(f'index.html: {len(html)//1024} KB, {len(pairs)} light-dark colours converted')
