import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import * as sass from 'sass-embedded'

const dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(dirname, '../..')

function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(rootDir, relativePath), 'utf8'))
}

const KNOWN_PLUGIN_CONFIG_KEYS = [
  'assets',
  'importNunjucksMacrosInto',
  'nunjucksPaths',
  'nunjucksMacros',
  'nunjucksFilters',
  'nunjucksFunctions',
  'sass',
  'scripts',
  'stylesheets',
  'templates',
  'pluginDependencies',
  'meta'
]

const KNOWN_META_URL_KEYS = ['documentation', 'releaseNotes', 'versionHistory']

function assertPlainObject(value, label) {
  expect(value, label).toBeTypeOf('object')
  expect(value, label).not.toBeNull()
  expect(Array.isArray(value), label).toBe(false)
}

function assertValidPrototypeCss(css) {
  expect(css).toContain('.defra-internal-header')
  expect(css).toContain('.v3-compact-table tbody th')
  expect(css).not.toContain('.govuk-table tbody th')
}

function listComponentMacroPaths(componentsDir) {
  return fs
    .readdirSync(componentsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const macroFile = path.join(componentsDir, entry.name, 'macro.njk')
      return fs.existsSync(macroFile)
        ? `wrc/components/${entry.name}/macro.njk`
        : null
    })
    .filter(Boolean)
    .sort()
}

describe('GOV.UK Prototype Kit plugin configuration', () => {
  const pkg = readJson('package.json')
  const config = readJson('govuk-prototype-kit.config.json')

  test('package publishes govuk-prototype-kit.config.json and dist', () => {
    expect(pkg.files).toContain('dist')
    expect(pkg.files).toContain('govuk-prototype-kit.config.json')
  })

  test('declares govuk-frontend v6+ plugin dependency', () => {
    expect(config.pluginDependencies).toContainEqual({
      packageName: 'govuk-frontend',
      minVersion: '6.0.0'
    })
  })

  test('declares valid root-relative assets, sass, and nunjucksPaths', () => {
    for (const key of ['assets', 'sass', 'nunjucksPaths']) {
      expect(Array.isArray(config[key])).toBe(true)
      expect(config[key].length).toBeGreaterThan(0)

      for (const entryPath of config[key]) {
        expect(entryPath.startsWith('/')).toBe(true)
        const resolved = path.join(rootDir, entryPath.slice(1))
        expect(fs.existsSync(resolved)).toBe(true)
      }
    }
  })

  test('registers every component macro with valid importFrom and macro definition', () => {
    const nunjucksRoot = path.join(rootDir, config.nunjucksPaths[0].slice(1))
    const actualMacros = listComponentMacroPaths(
      path.join(rootDir, 'dist/wrc/components')
    )
    const configuredMacros = config.nunjucksMacros
      .map((entry) => entry.importFrom)
      .sort()

    expect(configuredMacros).toEqual(actualMacros)

    for (const { importFrom, macroName } of config.nunjucksMacros) {
      const macroFile = path.join(nunjucksRoot, importFrom)
      expect(fs.existsSync(macroFile)).toBe(true)
      const content = fs.readFileSync(macroFile, 'utf8')
      expect(content).toContain(`macro ${macroName}(`)
    }
  })

  test('conforms to the GOV.UK Prototype Kit plugin config schema', () => {
    const keys = Object.keys(config)
    const nonMetaKeys = keys.filter((key) => key !== 'meta')

    expect(nonMetaKeys.length).toBeGreaterThan(0)
    for (const key of keys) {
      expect(KNOWN_PLUGIN_CONFIG_KEYS).toContain(key)
    }

    if (config.meta !== undefined) {
      assertPlainObject(config.meta, 'meta')
      for (const key of Object.keys(config.meta)) {
        expect(['urls', 'description']).toContain(key)
      }
      if (config.meta.description !== undefined) {
        expect(config.meta.description).toBeTypeOf('string')
      }
      if (config.meta.urls !== undefined) {
        assertPlainObject(config.meta.urls, 'meta.urls')
        for (const [key, url] of Object.entries(config.meta.urls)) {
          expect(KNOWN_META_URL_KEYS).toContain(key)
          expect(url).toMatch(/^https?:\/\/[^/]+\.[^/]+/)
        }
      }
    }

    if (config.pluginDependencies !== undefined) {
      for (const dependency of config.pluginDependencies) {
        assertPlainObject(dependency, 'pluginDependencies[]')
        expect(dependency.packageName).toBeTypeOf('string')
        if (dependency.minVersion !== undefined) {
          expect(dependency.minVersion).toBeTypeOf('string')
        }
        if (dependency.maxVersion !== undefined) {
          expect(dependency.maxVersion).toBeTypeOf('string')
        }
      }
    }

    for (const { importFrom, macroName } of config.nunjucksMacros) {
      expect(importFrom).toBeTypeOf('string')
      expect(importFrom.length).toBeGreaterThan(0)
      expect(macroName).toBeTypeOf('string')
      expect(macroName.length).toBeGreaterThan(0)
    }
  })

  test('every configured sass entry compiles in a Prototype Kit build', () => {
    const kitFrontendInit = path.join(
      rootDir,
      'node_modules/govuk-frontend/dist/govuk-prototype-kit/init.scss'
    )

    for (const sassEntry of config.sass) {
      const importPath = sassEntry.slice(1).replace(/\.scss$/, '')
      const v13Result = sass.compileString(
        `
        $govuk-prototype-kit-major-version: 13;
        $govuk-extensions-url-context: "/plugin-assets";
        @import "node_modules/govuk-frontend/dist/govuk-prototype-kit/init";
        @import "${importPath}";
      `,
        {
          loadPaths: [rootDir],
          quietDeps: true
        }
      )

      assertValidPrototypeCss(v13Result.css)

      // Match how Prototype Kit v14 generates .tmp/sass/_plugins.scss via
      // sassPlugins() and compiles with loadPaths and NodePackageImporter.
      const absoluteEntry = path.join(rootDir, sassEntry.slice(1))
      const v14Result = sass.compileString(
        `
        $govuk-extensions-url-context: "/plugin-assets";
        $govuk-plugins-url-context: "/plugin-assets";
        $govuk-prototype-kit-major-version: 13;
        @import "${kitFrontendInit.split(path.sep).join('/')}";
        @import "${absoluteEntry.split(path.sep).join('/')}";
      `,
        {
          url: pathToFileURL(path.join(rootDir, '.tmp/sass/_plugins.scss')),
          loadPaths: [rootDir],
          quietDeps: true,
          silenceDeprecations: ['import'],
          importers: [new sass.NodePackageImporter(rootDir)]
        }
      )

      assertValidPrototypeCss(v14Result.css)
    }
  })
})
