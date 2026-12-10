const fs = require('fs');
const path = require('path');
const source = __dirname;
const destination = process.argv[2] || path.resolve(source, '../outputs');
const photo = name => 'data:image/jpeg;base64,' + fs.readFileSync(path.join(source, name + '.jpg')).toString('base64');
const read = name => fs.readFileSync(path.join(source, name), 'utf8').replace(/^\uFEFF/, '');
const scriptJSON = value => JSON.stringify(value).replace(/</g, '\\u003c');
const engine = 'const FRAGMENT = ' + scriptJSON(read('glass.frag')) + ';\n' + read('renderer.js');
const mit = '<!-- Floating Light\n' + read('LICENSE').trim() + '\n-->\n';
const starter = read('starter.html').replace('<html lang="en">', '<html lang="en">\n' + mit).replace('__ENGINE__', () => engine);
const share = 'const COPY_CONTENT = ' + scriptJSON({ prompt: read('PROMPT.md'), starter }) + ';\n' + read('share.js');
const page = read('showcase.html')
  .replace('<html lang="en">', '<html lang="en">\n' + mit)
  .replace('__HERO__', () => photo('hero'))
  .replace('__SHORE__', () => photo('shore'))
  .replace('__SCRIPT__', () => engine + '\n' + read('glass.js'))
  .replace('__SHARE__', () => share);
fs.mkdirSync(destination, { recursive: true });
fs.writeFileSync(path.join(destination, process.argv[2] ? 'index.html' : 'liquid-glass.html'), page);
if (process.argv[2]) fs.writeFileSync(path.join(destination, 'starter.html'), starter);
