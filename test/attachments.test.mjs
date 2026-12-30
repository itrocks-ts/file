import { RequestFile }      from '@itrocks/request-response'
import { applyTransformer } from '@itrocks/transformer'
import { HTML }             from '@itrocks/transformer'
import { IGNORE }           from '@itrocks/transformer'
import { INPUT }            from '@itrocks/transformer'
import assert               from 'node:assert/strict'
import test                 from 'node:test'
import { Attachments }      from '../cjs/file.js'
import { Download }         from '../cjs/file.js'

class Document
{

	attachments = [{ content: '\x00\xff', id: 2, name: "test (été)'s.bin" }]

}

Attachments()(Document.prototype, 'attachments')

function request()
{
	return {
		data:      { field: 'attachments', file: '2' },
		getObject: () => new Document(),
		request:   { method: 'GET', session: { user: { id: 1 } } },
		type:      Document
	}
}

test('downloads preserve bytes and encode the original filename', async () =>
{
	const response = await new Download().html(request())

	assert.equal(response.statusCode, 200)
	assert.deepEqual(response.body, Buffer.from([0, 255]))
	const expected = "attachment; filename*=UTF-8''test%20%28%C3%A9t%C3%A9%29%27s.bin"
	assert.equal(response.headers['Content-Disposition'], expected)
	assert.equal(response.headers['X-Content-Type-Options'], 'nosniff')
})

test('empty controls and forged inputs cannot replace stored files', async () =>
{
	for (const value of [
		{ files: new RequestFile('', Buffer.alloc(0)) },
		{ files: { buffer: 'x', filename: 'other' } },
		{ remove: ['51'] }
	]) {
		assert.equal(await applyTransformer(value, new Document(), 'attachments', HTML, INPUT), IGNORE)
	}
})

test('only signed-in GET requests can download a file belonging to the owner', async () =>
{
	const action = new Download()
	const input  = request()

	input.data.file = '1'
	assert.equal((await action.html(input)).statusCode, 404)
	input.data.field = 'other'
	assert.equal((await action.html(input)).statusCode, 404)
	input.request.session = {}
	assert.equal((await action.html(input)).statusCode, 403)
	input.request.method = 'POST'
	assert.equal((await action.html(input)).statusCode, 405)
})

test('removing the final attachment leaves an empty collection', async () =>
{
	const result = await applyTransformer({ remove: '2' }, new Document(), 'attachments', HTML, INPUT)
	assert.deepEqual(result, [])
})
