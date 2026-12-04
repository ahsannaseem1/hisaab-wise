// Rules of the offline outbox (src/lib/offline.js). Run: npm run test:unit
// These are the rules that decide whether a change made offline reaches the server once, exactly once.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { applyOutbox, enqueue, isNetworkError, isPermanent } from '../src/lib/offline.js'

const add = (id, row, qid = `q-${id}-${Math.random()}`) => ({ op: 'insert', table: 'expenses', id, row, qid })
const upd = (id, row, qid = `q-${id}-${Math.random()}`) => ({ op: 'update', table: 'expenses', id, row, qid })
const del = (id, table = 'expenses') => ({ op: 'delete', table, id, qid: `q-del-${id}` })

describe('enqueue: no duplicates', () => {
  it('the same add queued twice (same id) stays ONE add', () => {
    let ops = enqueue([], add('a', { title: 'Chai', amount: 100 }))
    ops = enqueue(ops, add('a', { title: 'Chai', amount: 100 }))
    assert.equal(ops.length, 1)
    assert.equal(ops.filter((o) => o.op === 'insert' && o.id === 'a').length, 1)
  })

  it('a repeated add keeps the newest values and a new qid (so it is still sent)', () => {
    let ops = enqueue([], add('a', { amount: 100 }, 'q1'))
    ops = enqueue(ops, add('a', { amount: 120 }, 'q2'))
    assert.equal(ops[0].row.amount, 120)
    assert.equal(ops[0].qid, 'q2')
  })

  it('two different adds stay two adds', () => {
    let ops = enqueue([], add('a', { title: 'Chai' }))
    ops = enqueue(ops, add('b', { title: 'Chai' }))
    assert.equal(ops.length, 2)
  })

  it('editing an item added offline folds into its add (still one add, newest values)', () => {
    let ops = enqueue([], add('a', { title: 'Chai', amount: 100 }))
    ops = enqueue(ops, upd('a', { amount: 150 }))
    assert.equal(ops.length, 1)
    assert.equal(ops[0].op, 'insert')
    assert.deepEqual(ops[0].row, { title: 'Chai', amount: 150 })
  })

  it('several edits to a server item merge into one update', () => {
    let ops = enqueue([], upd('s', { title: 'x' }))
    ops = enqueue(ops, upd('s', { amount: 5 }))
    assert.equal(ops.length, 1)
    assert.deepEqual(ops[0].row, { title: 'x', amount: 5 })
  })

  it('add then delete offline: the server never hears about it', () => {
    let ops = enqueue([], add('a', { title: 'Typo' }))
    ops = enqueue(ops, del('a'))
    assert.equal(ops.length, 0)
  })

  it('add then delete while that add is being sent: the delete still goes', () => {
    const a = add('a', { title: 'Typo' })
    const ops = enqueue(enqueue([], a), del('a'), a)
    assert.deepEqual(ops.map((o) => o.op), ['delete'])
  })

  it('deleting a category drops its queued expense adds', () => {
    let ops = enqueue([], { op: 'insert', table: 'categories', id: 'c', row: { name: 'New' }, qid: 'qc' })
    ops = enqueue(ops, add('e', { category_id: 'c' }))
    ops = enqueue(ops, del('c', 'categories'))
    assert.equal(ops.length, 0)
  })

  it('does not change the list it was given', () => {
    const ops = [add('a', { amount: 1 }, 'q1')]
    const before = JSON.stringify(ops)
    enqueue(ops, upd('a', { amount: 2 }))
    assert.equal(JSON.stringify(ops), before)
  })
})

describe('applyOutbox: what the screen shows', () => {
  const server = { expenses: [{ id: 's', title: 'Groceries', spent_on: '2026-12-01', amount: 10 }], categories: [] }

  it('a queued add appears once, marked not synced', () => {
    const out = applyOutbox(server, [add('a', { title: 'Chai', spent_on: '2026-12-02' })])
    assert.equal(out.expenses.filter((r) => r.id === 'a').length, 1)
    assert.equal(out.expenses.find((r) => r.id === 'a')._pending, true)
  })

  it('an add that already reached the server is NOT shown twice', () => {
    const synced = { ...server, expenses: [...server.expenses, { id: 'a', title: 'Chai', spent_on: '2026-12-02' }] }
    const out = applyOutbox(synced, [add('a', { title: 'Chai', spent_on: '2026-12-02' })])
    assert.equal(out.expenses.filter((r) => r.id === 'a').length, 1)
  })

  it('the same add listed twice in an old outbox is still shown once', () => {
    const op = add('a', { title: 'Chai', spent_on: '2026-12-02' })
    const out = applyOutbox(server, [op, { ...op, qid: 'other' }])
    assert.equal(out.expenses.filter((r) => r.id === 'a').length, 1)
  })

  it('queued edits and deletes are shown', () => {
    assert.equal(applyOutbox(server, [upd('s', { amount: 99 })]).expenses[0].amount, 99)
    assert.equal(applyOutbox(server, [del('s')]).expenses.length, 0)
  })

  it('newest date first', () => {
    const out = applyOutbox(server, [add('old', { spent_on: '2026-11-01' }), add('new', { spent_on: '2026-12-03' })])
    assert.deepEqual(out.expenses.map((r) => r.id), ['new', 's', 'old'])
  })
})

describe('errors: wait or give up', () => {
  it('network failures wait for the connection', () => {
    assert.equal(isNetworkError(new TypeError('Failed to fetch')), true)
    assert.equal(isNetworkError(new TypeError('Load failed')), true) // Safari
    assert.equal(isNetworkError({ message: 'duplicate key' }), false)
  })
  it('data errors are permanent (dropped, user told) – everything else is retried', () => {
    assert.equal(isPermanent({ code: '23505' }), true)
    assert.equal(isPermanent({ code: '22P02' }), true)
    assert.equal(isPermanent({ code: 'PGRST301' }), false) // expired token: retry later
    assert.equal(isPermanent({}), false)
  })
})
