import { Representative } from '@itrocks/class-view'
import { MaxLength }      from '@itrocks/length'
import type { Binary }    from '@itrocks/property-type'
import { Required }       from '@itrocks/required'

@Representative('name')
export class Attachment
{

	@MaxLength(16_777_215)
	content?: Binary

	description = ''

	@Required()
	name = ''

}
