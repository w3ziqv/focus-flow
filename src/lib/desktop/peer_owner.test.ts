import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LocalPeer, closeLocalPeersForOwnerChange, localPeerOwnerScope } from './peer'
import { LocalReplica, localReplicaKey } from './replica'
import { replicaStorageKey } from './replicaKey'
import { getPersistence } from './runtime'
import { loadSessions, saveLastSyncedProjectId, saveLastSyncedUid, saveSessions } from '../storage'

const channels: RTCDataChannel[] = []
const connections: LocalPeer[] = []
const replicaOf = (id: string, task: string) => ({ id, date: '2026-11-04T12:00:00Z', minutes: 25, task })
const frames = (data: string) => {
  const result = [JSON.stringify({ type: 'begin', size: data.length })]
  for (let i = 0; i < data.length; i += 12 * 1024) result.push(JSON.stringify({ type: 'chunk', data: data.slice(i, i + 12 * 1024) }))
  result.push(JSON.stringify({ type: 'end' }))
  return result
}

beforeEach(() => {
  localStorage.clear()
  channels.length = 0
  vi.stubGlobal('RTCPeerConnection', class {
    iceGatheringState = 'complete'
    localDescription = { toJSON: () => ({ type: 'offer', sdp: '' }) }
    createDataChannel() {
      const channel = { label: 'focus-flow-v3', readyState: 'open', bufferedAmount: 0, send: vi.fn(), close: vi.fn() } as unknown as RTCDataChannel
      channels.push(channel)
      return channel
    }
    async createOffer() { return { type: 'offer', sdp: '' } }
    async setLocalDescription() {}
    close() {}
  })
})
afterEach(() => {
  connections.splice(0).forEach(peer => peer.disconnect())
  vi.unstubAllGlobals()
})
async function open() {
  const peer = new LocalPeer(() => {})
  connections.push(peer)
  await peer.offer()
  return { peer, channel: channels.at(-1)! }
}

describe('peer pairing owner scope', () => {
  it('binds the owner scope to the account markers', () => {
    expect(localPeerOwnerScope()).toBe('local|default')
    saveLastSyncedUid('user-a')
    saveLastSyncedProjectId('project-a')
    expect(localPeerOwnerScope()).toBe('user-a|project-a')
  })

  it('stops syncing when the account owner changes after pairing', async () => {
    const { peer, channel } = await open()
    const sent = vi.spyOn(channel, 'send').mockClear()
    saveSessions([replicaOf('old-owner-session', 'Old owner history')])
    saveLastSyncedUid('user-b')
    await expect(peer.sync()).rejects.toThrow('Peer pairing belongs to a different account')
    expect(sent).not.toHaveBeenCalled()
    expect(peer.status).toBe('pairing')
  })

  it('refuses an archive that another account stamped', async () => {
    const { peer, channel } = await open()
    saveSessions([replicaOf('old-owner-session', 'Old owner history')])
    const foreign = JSON.stringify({ app: 'focus-flow', owner: 'user-a|project-a', document: new LocalReplica().capture() })
    saveSessions([])
    for (const frame of frames(foreign)) channel.onmessage?.call(channel, { data: frame } as MessageEvent)
    expect(peer.status).toBe('error')
    expect(loadSessions()).toHaveLength(0)
  })

  it('lets a live peer re-pair under a new account without the old history', async () => {
    const { peer } = await open()
    saveSessions([replicaOf('old-owner-session', 'Old owner history')])
    new LocalReplica().capture()
    // Same object, new account: the pairing must rebuild its replica.
    saveSessions([replicaOf('new-owner-session', 'New owner history')])
    saveLastSyncedUid('user-b')
    await peer.offer()
    const channel = channels.at(-1)!
    const sent: string[] = []
    vi.spyOn(channel, 'send').mockImplementation(((raw: string) => { sent.push(raw) }) as never)
    await peer.sync()
    const payload = JSON.parse(sent.map(frame => JSON.parse(frame) as { data?: string }).map(frame => frame.data ?? '').join(''))
    expect(payload.document.records['session:old-owner-session']).toBeUndefined()
    expect(payload.document.records['session:new-owner-session']).toBeDefined()
    expect(payload.owner).toBe('user-b|default')
  })

  it('closes open channels and keeps each owner on its own replica', async () => {
    const { peer } = await open()
    saveSessions([replicaOf('old-owner-session', 'Old owner history')])
    new LocalReplica().capture()
    expect(getPersistence().getItem(localReplicaKey())).toContain('old-owner-session')
    // The consented account switch replaces local history and switches owner.
    saveSessions([])
    saveLastSyncedUid('user-b')
    closeLocalPeersForOwnerChange()
    expect(peer.status).toBe('disconnected')
    const fresh = new LocalReplica().capture()
    expect(fresh.records['session:old-owner-session']).toBeUndefined()
    // The previous owner keeps its own document, so returning to it restores nothing foreign.
    expect(getPersistence().getItem(replicaStorageKey('user-a', 'project-a'))).toBeNull()
    saveLastSyncedUid(null)
    expect(new LocalReplica().capture().records['session:old-owner-session']).toBeDefined()
  })
})
