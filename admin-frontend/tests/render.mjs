// Run the actual TSX components in Node using the project's existing JSX compiler.
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { transformSync } from 'rolldown/experimental';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('.') && context.parentURL) {
      const base = new URL(specifier, context.parentURL);
      for (const suffix of ['.ts', '.tsx', '/index.ts']) {
        const url = new URL(base.href + suffix);
        if (existsSync(url)) return { url: url.href, shortCircuit: true };
      }
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (!/\.tsx?$/.test(url)) return next(url, context);
    const { code } = transformSync(fileURLToPath(url), readFileSync(new URL(url), 'utf8'), {
      define: { 'import.meta.env': '{}' },
    });
    return { format: 'module', source: code, shortCircuit: true };
  },
});

const { DataProvider } = await import('../src/context/DataContext.tsx');
const { AuthProvider } = await import('../src/context/AuthContext.tsx');

export function render(Page, path, values) {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem(key) { return JSON.stringify(values[key]) ?? null; },
  } });
  try {
    const route = h(Route, { path: '/:page/:id?', element: h(Page) });
    const router = h(MemoryRouter, { initialEntries: [path] }, h(Routes, null, route));
    return renderToStaticMarkup(h(AuthProvider, null, h(DataProvider, null, router)));
  } finally {
    delete globalThis.localStorage;
  }
}
