import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const version = JSON.parse(readFileSync('package.json', 'utf8')).version
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
assert.equal(lock.version, version, 'npm lockfile version differs from the application')
assert.equal(lock.packages[''].version, version, 'npm root package version differs from the application')
const cargo = readFileSync('src-tauri/Cargo.toml', 'utf8')
assert.equal(/^version = "([^"]+)"$/m.exec(cargo)?.[1], version, 'Cargo package version differs from the application')
const cargoLock = readFileSync('src-tauri/Cargo.lock', 'utf8')
assert.equal(/\[\[package\]\]\nname = "focus-flow"\nversion = "([^"]+)"/.exec(cargoLock)?.[1], version, 'Cargo lockfile version differs from the application')
const tauri = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8'))
assert.equal(tauri.version, '../package.json', 'Tauri must read the application version from ../package.json')

if (import.meta.main) {
  console.log(`Application version ${version} verified.`)
}
