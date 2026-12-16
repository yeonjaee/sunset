// Exercise the extracted clients from an unrelated working directory.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const out = resolve(process.argv[2])
const read = path => readFileSync(path, 'utf8')
const json = path => JSON.parse(read(path))
const version = json('MCP/plugin/plugin.json').version
const actions = ['check', 'migrate']
const snapshot = read('../../data/sunset.json')
const model = JSON.parse(snapshot).models[0]
const run = (cmd, args, opts) => execFileSync(cmd, args, { encoding: 'utf8', ...opts })
run('shasum', ['-a', '256', '-c', 'SHA256SUMS.txt'], { cwd: out })

function extract(name, suffix = '') {
  const path = join(out, 'unpacked ' + name)
  run('unzip', ['-q', join(out, `Sunset-${name}-${version}${suffix}.zip`), '-d', path])
  return path
}

function check(command, args) {
  assert.equal(read(join(dirname(command), 'sunset.json')), snapshot)
  run('codesign', ['--verify', '--strict', '--all-architectures', command])
  const calls = [
    ['initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: {name:'package-test',version:'1'} }],
    ['tools/list', {}],
    ['tools/call', { name:'check_models', arguments:{ models:[{id:model.id,provider:model.provider,platform:model.platform,region:model.region}] } }]
  ]
  const input = calls.map(([method,params],id) => JSON.stringify({ jsonrpc:'2.0', id, method, params })).join('\n') + '\n'
  const output = run(command, args, { cwd:out, input, timeout:10000, env:{ HOME:out, CFFIXED_USER_HOME:out } })
  const [init,list,lookup] = output.trim().split('\n').map(line => JSON.parse(line).result)
  assert.equal(init.serverInfo.version, version)
  assert.deepEqual(list.tools.map(tool => tool.name), ['check_models'])
  const answer = lookup.structuredContent
  assert.equal(answer.source, 'bundled')
  assert.ok(answer.warning)
  assert.equal(answer.results[0].key, model.key)
}

check(join(extract('MCP','-macOS'), 'Sunset-MCP/sunset-mcp'), [])
const standalone = extract('Skill')
for (const action of actions) {
  const file = `sunset-${action}/SKILL.md`
  assert.equal(read(join(standalone, file)), read(join('MCP/skills', file)))
}
for (const name of ['OpenAI', 'Claude']) {
  const folder = extract(name)
  const openai = name === 'OpenAI'
  const manifest = json(join(folder, openai ? 'plugin.json' : '.claude-plugin/plugin.json'))
  assert.equal(manifest.version, version)
  for (const action of actions) {
    const skill = read(join(folder, 'skills', action, 'SKILL.md'))
    assert.ok(skill.startsWith(`---\nname: ${action}\n`))
    assert.equal(skill.replace(/^name: /m, 'name: sunset-'), read(join(standalone, `sunset-${action}/SKILL.md`)))
  }
  if (openai) assert.equal(manifest.extensions['com.openai'].requires_local_executor, true)
  const server = json(join(folder, openai ? 'mcp.json' : '.mcp.json')).mcpServers.sunset
  assert.equal(server.type, 'stdio')
  // Codex requires a contained ./ command. Claude expands its own root variable.
  assert.equal(server.command, openai ? './bin/sunset-mcp' : '${CLAUDE_PLUGIN_ROOT}/server/sunset-mcp')
  const command = resolve(folder, server.command.replace('${CLAUDE_PLUGIN_ROOT}', folder))
  assert.ok(resolve(command).startsWith(folder + '/'))
  check(command, server.args)
}
console.log('PASS · standalone, skill, OpenAI and Claude archives')
