import type { Request }            from '@itrocks/action-request'
import type { ObjectOrType }       from '@itrocks/class-type'
import type { Type }               from '@itrocks/class-type'
import { Component }               from '@itrocks/composition'
import { decorate }                from '@itrocks/decorator/property'
import { decoratorOf }             from '@itrocks/decorator/property'
import { controlField }            from '@itrocks/form-controls'
import type { ControlScope }       from '@itrocks/form-controls'
import { escapeHtml }              from '@itrocks/form-controls'
import { ReflectProperty }         from '@itrocks/reflect'
import { RequestFile }             from '@itrocks/request-response'
import { Response }                from '@itrocks/request-response'
import { routeOf }                 from '@itrocks/route'
import { Template }                from '@itrocks/template'
import { EDIT }                    from '@itrocks/transformer'
import { HTML }                    from '@itrocks/transformer'
import { IGNORE }                  from '@itrocks/transformer'
import { INPUT }                   from '@itrocks/transformer'
import { OUTPUT }                  from '@itrocks/transformer'
import { setPropertyTransformers } from '@itrocks/transformer'
import type { Attachment }         from './attachment'

type SavedAttachment = Attachment & { id: number | string }
type Upload          = { files?: RequestFile | RequestFile[], remove?: string | string[] }

const attachments = Symbol('attachments')

export function Attachments<T extends object>()
{
	return (target: T, property: Extract<keyof T, string | symbol>) =>
	{
		Component<T>()(target, property)
		decorate<T>(attachments, true)(target, property)
		setPropertyTransformers(target, property, [
			{ direction: EDIT,   format: HTML, transformer: editAttachments },
			{ direction: INPUT,  format: HTML, transformer: inputAttachments },
			{ direction: OUTPUT, format: HTML, transformer: outputAttachments }
		])
	}
}

export function attachmentsOf<T extends object>(target: ObjectOrType<T>, property: keyof T)
{
	return decoratorOf(target, property, attachments, false)
}

function editAttachments<T extends object>(
	files: SavedAttachment[], target: ObjectOrType<T>, property: keyof T, scope?: ControlScope
) {
	return render(files, target, property, controlField(target, property, scope))
}

async function inputAttachments<T extends object>(value: Upload, target: ObjectOrType<T>, property: keyof T)
{
	if ((typeof target !== 'object') || !value) return IGNORE

	const files  = [value.files ?? []].flat().filter(file => (file instanceof RequestFile) && file.filename)
	const remove = new Set([value.remove ?? []].flat().map(String))
	if (!files.length && !remove.size) return IGNORE

	const current = (await target[property] ?? []) as SavedAttachment[]
	const result  = current.filter(file => !remove.has(String(file.id))) as Attachment[]
	if (!files.length) {
		return (result.length === current.length) ? IGNORE : result
	}

	const FileType = new ReflectProperty(target, property).collectionType.elementType.type as Type<Attachment>
	for (const file of files) {
		if (file.buffer.length > 16_777_215) {
			throw new RangeError('Attachment exceeds 16,777,215 bytes')
		}
		const attachment   = new FileType()
		attachment.content = file.buffer.toString('latin1')
		attachment.name    = file.filename
		result.push(attachment)
	}
	return result
}

function outputAttachments<T extends object>(files: SavedAttachment[], target: ObjectOrType<T>, property: keyof T)
{
	return files?.length
		? render(files, target, property)
		: ''
}

function render<T extends object>(
	files: SavedAttachment[] = [], target: ObjectOrType<T>, property: keyof T, field?: ReturnType<typeof controlField>
) {
	const url = routeOf(target, 'download') + '?field=' + encodeURIComponent(String(property))
	return new Template().include(__dirname + '/attachments.html', {
		field,
		files: files.map(file => ({
			description: escapeHtml(file.description || ''),
			id:          file.id,
			name:        escapeHtml(file.name),
			remove:      field?.name,
			url:         url + '&amp;file=' + file.id
		}))
	})
}

export class Download
{

	async html(request: Request<Record<string, SavedAttachment[]>>)
	{
		if (request.request.method !== 'GET') {
			return new Response('', 405, { Allow: 'GET' })
		}
		if (!request.request.session.user) {
			return new Response('', 403)
		}
		const { field, file } = request.data
		if ((typeof field !== 'string') || !attachmentsOf(request.type, field) || (typeof file !== 'string')) {
			return new Response('', 404)
		}
		const object     = await request.getObject()
		const attachment = object && (await object[field])?.find(item => String(item.id) === file)
		if (attachment?.content == null) {
			return new Response('', 404)
		}

		const name = encodeURIComponent(attachment.name)
			.replace(/['()*]/g, character => '%' + character.charCodeAt(0).toString(16).toUpperCase())
		return new Response(Buffer.from(attachment.content, 'latin1'), 200, {
			'Cache-Control':          'private, no-store',
			'Content-Disposition':    `attachment; filename*=UTF-8''${name}`,
			'Content-Type':           'application/octet-stream',
			'X-Content-Type-Options': 'nosniff'
		})
	}

}
