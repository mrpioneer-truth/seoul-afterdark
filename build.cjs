// Produce a portable single-page release. Firebase is loaded only for online features.
const fs = require('node:fs'),
  path = require('node:path');
function bytes(name) {
  return fs.readFileSync(path.join(__dirname, name));
}
function uri(name, type) {
  return 'data:' + type + ';base64,' + bytes('assets/' + name).toString('base64');
}
const list = (dir, ext) =>
  fs
    .readdirSync(path.join(__dirname, 'assets', dir))
    .filter((f) => f.endsWith(ext))
    .map((f) => dir + '/' + f.slice(0, -ext.length));
const audio = Object.fromEntries(
  ['cuckoo', 'auto', 'wyclif', 'industrial', ...list('sfx', '.mp3'), ...list('news', '.mp3')].map((name) => [
    name,
    uri(name + '.mp3', 'audio/mpeg'),
  ]),
);
const images = Object.fromEntries(list('beasts', '.png').map((name) => [name, uri(name + '.png', 'image/png')]));
let html = bytes('index.html')
  .toString()
  .replace(/assets\/(title|door|places|mon|pair)\.png/g, (_, name) => uri(name + '.png', 'image/png'))
  .replace('assets/sky.png', uri('sky.png', 'image/png'))
  .replace('assets/Galmuri11-Bold.woff2', uri('Galmuri11-Bold.woff2', 'font/woff2'))
  .replace(
    '</head>',
    () =>
      '<!--\n' +
      bytes('assets/LICENSE.txt') +
      '\n-->\n<script>window.embeddedAudio=' +
      JSON.stringify(audio) +
      ';window.embeddedImages=' +
      JSON.stringify(images) +
      '</script></head>',
  )
  .replace(
    /<script src="(src\/\w+\.js)(?:\?v=[\d.]+)?"><\/script>/g,
    (_, file) => '<script>\n' + bytes(file) + '\n</script>',
  );
fs.writeFileSync(process.argv[2] || 'Seoul-Afterdark.html', html);
