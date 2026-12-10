const fs = require('fs');
const path = require('path');
const source = __dirname;
const destination = process.argv[2] || path.resolve(source, '../outputs');
const standalone = !process.argv[2];
const photo = name => 'data:image/jpeg;base64,' + fs.readFileSync(path.join(source, name + '.jpg')).toString('base64');
const read = name => fs.readFileSync(path.join(source, name), 'utf8').replace(/^\uFEFF/, '');
const scriptJSON = value => JSON.stringify(value).replace(/</g, '\\u003c');
const engine = 'const FRAGMENT = ' + scriptJSON(read('glass.frag')) + ';\n' + read('renderer.js');
const license = read('LICENSE').trim();
const mit = '<!-- Floating Light\n' + license + '\n-->\n';
const starter = read('starter.html').replace('<html lang="en">', '<html lang="en">\n' + mit).replace('__ENGINE__', () => engine);
const component = '/* Floating Light\n' + license + '\n*/\n(() => {\n' + engine + '\n' + read('component.js') + '\n})();\n';
const share = 'const COPY_CONTENT = ' + scriptJSON({
  prompt: read('PROMPT.md'), starter, component: '<script>\n' + component + '</script>\n',
  example: read('component-example.html')
}) + ';\n' + read('share.js');
const site = engine + '\n' + read('glass.js') + '\n' + share;
const page = read('showcase.html')
  .replace('<html lang="en">', '<html lang="en">\n' + mit)
  .replace('__HERO__', () => standalone ? photo('hero') : 'src/hero.jpg')
  .replace('__SHORE__', () => standalone ? photo('shore') : 'src/shore.jpg')
  .replace('__BUNDLE__', () => standalone ? '<script>\n' + site + '\n</script>' : '<script src="site.js"></script>');
fs.mkdirSync(destination, { recursive: true });
fs.writeFileSync(path.join(destination, standalone ? 'liquid-glass.html' : 'index.html'), page);
if (!standalone) {
  fs.writeFileSync(path.join(destination, 'starter.html'), starter);
  fs.writeFileSync(path.join(destination, 'liquid-glass.js'), component);
  fs.writeFileSync(path.join(destination, 'site.js'), site);
}
