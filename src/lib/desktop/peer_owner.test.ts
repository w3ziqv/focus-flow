import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LocalPeer, closeLocalPeersForOwnerChange, localPeerOwnerScope } from './peer'
import { LocalReplica, DOCUMENT_KEY } from './replica'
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

  it('refuses a queued replica from the previous owner after an account change', async () => {
    const { peer, channel } = await open()
    saveSessions([replicaOf('old-owner-session', 'Old owner history')])
    const data = JSON.stringify(new LocalReplica().capture())
    localStorage.clear()
    saveLastSyncedUid('user-b')
    for (const frame of frames(data)) channel.onmessage?.call(channel, { data: frame } as MessageEvent)
    expect(peer.status).toBe('error')
    expect(loadSessions()).toHaveLength(0)
  })

  it('closes open channels and drops the shared replica on owner change', async () => {
    const { peer } = await open()
    saveSessions([replicaOf('old-owner-session', 'Old owner history')])
    new LocalReplica().capture()
    expect(getPersistence().getItem(DOCUMENT_KEY)).toContain('old-owner-session')
    // The consented account switch replaces local history and switches owner.
    saveSessions([])
    saveLastSyncedUid('user-b')
    closeLocalPeersForOwnerChange()
    expect(peer.status).toBe('disconnected')
    expect(getPersistence().getItem(DOCUMENT_KEY)).toBeNull()
    const fresh = new LocalReplica().capture()
    expect(fresh.records['session:old-owner-session']).toBeUndefined()
  })
})
