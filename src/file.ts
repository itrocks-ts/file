import { inherits }       from '@itrocks/class-type'
import { isAnyType }      from '@itrocks/class-type'
import { Representative } from '@itrocks/class-view'
import { ReflectClass }   from '@itrocks/reflect'
import { Required }       from '@itrocks/required'
import { Store }          from '@itrocks/store'
import { attachmentsOf }  from './attachments'

export { Attachment }               from './attachment'
export { Attachments }              from './attachments'
export { Download }                 from './attachments'
export { FileStorage }              from './storage'
export { LocalFileStorage }         from './storage'
export { fileStorage }              from './storage'
export { setFileStorage }           from './storage'
export { initFileHtmlTransformers } from './transformers'
export { initFileTransformers }     from './transformers'

@Representative('name') @Store()
export class File
{

	content?: Buffer

	@Required()
	name = ''

}

class ReflectClassHasFileProperty<T extends object> extends ReflectClass<T>
{

	hasFileProperty()
	{
		for (const property of this.properties) {
			if (attachmentsOf(this.type, property.name)) return true
			const type = property.type.lead
			if (isAnyType(type) && inherits(type, File)) {
				return true
			}
		}
		return false
	}

}
// @ts-ignore hasFileProperty used in templates
ReflectClass.prototype.hasFileProperty = ReflectClassHasFileProperty.prototype.hasFileProperty
