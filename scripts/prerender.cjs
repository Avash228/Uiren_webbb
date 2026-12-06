/* Build-time static HTML for GitHub Pages; React replaces it on startup.
   No server runtime and no browser dependency. */
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const React = require('react');
const { renderToString } = require('react-dom/server');

const root = path.resolve(__dirname, '..');
for (const extension of ['.ts', '.tsx']) {
  require.extensions[extension] = (module, filename) => {
    const output = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      fileName: filename,
      compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true }
    });
    module._compile(output.outputText, filename);
  };
}
require.extensions['.css'] = () => {};
const { Homepage } = require(path.join(root, 'src/Homepage.tsx'));
const pages = {
  ru: { title: 'ÜIREN — бесплатное образование и наставничество', description: 'Үйрен — некоммерческий образовательный проект: бесплатные онлайн-занятия и поддержка волонтёров-наставников для детей.', lang: 'ru', og: 'ru_RU' },
  kz: { title: 'ÜIREN — тегін білім және тәлімгерлік', description: 'Үйрен — балаларға тегін онлайн сабақтар мен ерікті тәлімгерлердің қолдауын ұсынатын коммерциялық емес білім беру жобасы.', lang: 'kk', og: 'kk_KZ' },
  en: { title: 'ÜIREN — free education and mentorship', description: 'ÜIREN is a nonprofit educational project providing children with free online tutoring and support from volunteer mentors.', lang: 'en', og: 'en_US' }
};
const escape = value => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const source = fs.readFileSync(path.join(root, 'build/index.html'), 'utf8');
function page(language, pathname) {
  const content = pages[language];
  const url = `https://avash228.github.io/Uiren_webbb${pathname}`;
  let html = source
    .replace(/<html lang="[^"]*"/, `<html lang="${content.lang}"`)
    .replace(/<title>[^<]*<\/title>/, `<title>${escape(content.title)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*/, `$1${escape(content.description)}`)
    .replace(/(<meta property="og:title" content=")[^"]*/, `$1${escape(content.title)}`)
    .replace(/(<meta property="og:description" content=")[^"]*/, `$1${escape(content.description)}`)
    .replace(/(<meta name="twitter:title" content=")[^"]*/, `$1${escape(content.title)}`)
    .replace(/(<meta name="twitter:description" content=")[^"]*/, `$1${escape(content.description)}`)
    .replace(/(<meta property="og:url" content=")[^"]*/, `$1${url}`)
    .replace(/(<meta property="og:locale" content=")[^"]*/, `$1${content.og}`)
    .replace(/(<link rel="canonical" href=")[^"]*/, `$1${url}`)
    .replace('<div id="root"></div>', `<div id="root">${renderToString(React.createElement(Homepage, { language }))}</div>`);
  if (!html.includes('<h1')) throw new Error(`Static content missing: ${language}`);
  return html;
}
fs.writeFileSync(path.join(root, 'build/index.html'), page('ru', '/'));
for (const language of Object.keys(pages)) {
  const directory = path.join(root, 'build', language);
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(path.join(directory, 'index.html'), page(language, `/${language}/`));
}
// Static 404 keeps legacy hash URLs available; unknown paths use the homepage.
fs.writeFileSync(path.join(root, 'build/404.html'), page('ru', '/'));
fs.writeFileSync(path.join(root, 'build/.nojekyll'), '');
console.log('Prerendered /, /ru/, /kz/, /en/ and 404.html.');
