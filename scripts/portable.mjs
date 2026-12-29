// Pack the synthetic, local-only Expo web build for use without a server.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
const root = 'dist-demo'
const read = (path) => readFileSync(path, 'utf8')
const index = read(join(root, 'index.html'))
const script = /<script src="\/([^"]+)" defer><\/script>/
const match = index.match(script)
if (!match) throw Error('Unexpected Expo entry point')
let js = read(join(root, match[1]))
if (!js.includes('Explore the demo'))
  throw Error('Build with npm run build:demo first')
const fonts = js.match(/\/assets\/[^"]+\.ttf/g) || []
if (fonts.length !== 3) throw Error('Expected three bundled typefaces')
for (const font of fonts)
  js = js.replaceAll(
    font,
    'data:font/ttf;base64,' + readFileSync(join(root, font)).toString('base64'),
  )
const notices = []
for (const dep of [
  'react',
  'react-dom',
  'react-native',
  'react-native-web',
  'react-native-svg',
  'react-native-safe-area-context',
  '@react-native-async-storage/async-storage',
  '@expo-google-fonts/inter',
  '@expo-google-fonts/ibm-plex-mono',
  'expo-font',
  'expo-modules-core',
  '@expo/metro-runtime',
]) {
  const folder = join('node_modules', dep)
  if (!existsSync(folder)) continue
  for (const file of readdirSync(folder).filter((n) =>
    /^licen[cs]e/i.test(n),
  )) {
    notices.push(dep + '\n' + read(join(folder, file)))
  }
}
const html = index
  .replace(
    script,
    () => '<script>' + js.replace(/<\/script/gi, '<\\/script') + '</script>',
  )
  .replace(
    '</body>',
    () =>
      '<template id="notices">' +
      notices.join('\n\n').replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
      '</template></body>',
  )
writeFileSync('dist-demo/Twelve-demo.html', html)
