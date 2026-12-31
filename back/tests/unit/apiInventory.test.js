const fs = require('node:fs');
const path = require('node:path');
const spec = require('../../src/docs/swagger.json');

test('Swagger covers each mounted API method, path parameter and retired endpoint', () => {
  const root = path.join(__dirname, '../..');
  const source = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const imports = new Map([...source.matchAll(/const (\w+) = require\('(.+?\.routes)'\)/g)]
    .map(([, name, file]) => [name, file]));
  const actual = [...source.matchAll(/app\.(get|post|put|patch|delete)\('(\/api\/[^']+)'/g)]
    .map(([, method, endpoint]) => method + ' ' + endpoint);
  for (const [, prefix, expression] of source.matchAll(/app\.use\('(\/api\/[^']+)', (.+)\);/g)) {
    const file = imports.get(expression) || /^require\('(.+?\.routes)'\)$/.exec(expression)?.[1];
    if (!file) continue; // JSON limits and other middleware
    const router = require(path.join(root, file));
    for (const { route } of router.stack) {
      if (!route) continue;
      const endpoint = (prefix + route.path).replace(/\/$/, '').replace(/:(\w+)/g, '{$1}');
      for (const method of Object.keys(route.methods)) actual.push(method + ' ' + endpoint);
    }
  }

  const documented = [];
  for (const [endpoint, operations] of Object.entries(spec.paths)) {
    for (const [method, operation] of Object.entries(operations)) {
      if (method === 'parameters') continue;
      documented.push(method + ' ' + endpoint);
      const names = [...endpoint.matchAll(/\{(\w+)\}/g)].map(([, name]) => name);
      const params = [...(operations.parameters || []), ...(operation.parameters || [])];
      expect(params.filter(p => p.in === 'path' && p.required).map(p => p.name).sort()).toEqual(names.sort());
      if (operation.deprecated) expect(operation.responses['410']).toBeDefined();
    }
  }
  expect(documented.sort()).toEqual(actual.sort());
});
