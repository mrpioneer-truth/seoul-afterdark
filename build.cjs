// Produce a portable single-page release. Firebase is loaded only for online features.
const fs = require('node:fs'),
  path = require('node:path');
function bytes(name) {
  return fs.readFileSync(path.join(__dirname, name));
}
function uri(name, type) {
  return 'data:' + type + ';base64,' + bytes('assets/' + name).toString('base64');
}
const audio = Object.fromEntries(
  ['cuckoo', 'auto', 'wyclif', 'industrial'].map((name) => [name, uri(name + '.mp3', 'audio/mpeg')]),
);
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
      '</script></head>',
  )
  .replace(
    /<script src="(src\/\w+\.js)(?:\?v=[\d.]+)?"><\/script>/g,
    (_, file) => '<script>\n' + bytes(file) + '\n</script>',
  );
fs.writeFileSync(process.argv[2] || 'Seoul-Afterdark.html', html);
