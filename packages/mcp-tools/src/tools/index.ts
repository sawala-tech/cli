import type { ToolDefinition, ToolGroup } from '../types'
import { berkasnaGetAssetTool } from './berkasna-get-asset'
import { berkasnaListAssetsTool } from './berkasna-list-assets'
import { datanaCreateCollectionTool } from './datana-create-collection'
import { datanaCreateRecordTool } from './datana-create-record'
import { datanaDeleteRecordTool } from './datana-delete-record'
import { datanaGetCollectionTool } from './datana-get-collection'
import { datanaGetRecordTool } from './datana-get-record'
import { datanaListCollectionsTool } from './datana-list-collections'
import { datanaListRecordsTool } from './datana-list-records'
import { datanaPublishRecordTool } from './datana-publish-record'
import { datanaUnpublishRecordTool } from './datana-unpublish-record'
import { datanaUpdateCollectionTool } from './datana-update-collection'
import { datanaUpdateRecordTool } from './datana-update-record'
import { formulirGetFormTool } from './formulir-get-form'
import { formulirGetSubmissionTool } from './formulir-get-submission'
import { formulirListFormsTool } from './formulir-list-forms'
import { formulirListSubmissionsTool } from './formulir-list-submissions'
import { kontenaCreateEntryTool } from './kontena-create-entry'
import { kontenaCreateSchemaTool } from './kontena-create-schema'
import { kontenaDeleteEntryTool } from './kontena-delete-entry'
import { kontenaDeleteSchemaTool } from './kontena-delete-schema'
import { kontenaGetEntryTool } from './kontena-get-entry'
import { kontenaGetSchemaTool } from './kontena-get-schema'
import { kontenaListEntriesTool } from './kontena-list-entries'
import { kontenaListSchemasTool } from './kontena-list-schemas'
import { kontenaPublishEntryTool } from './kontena-publish-entry'
import { kontenaUnpublishEntryTool } from './kontena-unpublish-entry'
import { kontenaUpdateEntryTool } from './kontena-update-entry'
import { kontenaUpdateSchemaTool } from './kontena-update-schema'
import { listOrgsTool } from './list-orgs'
import { listProjectsTool } from './list-projects'
import { whoamiTool } from './whoami'

/**
 * Every Sawala tool. The order is the order `tools/list`
 * returns and the order hosts surface in their UI.
 */
export const ALL_TOOLS: ReadonlyArray<ToolDefinition<unknown>> = [
  whoamiTool,
  listOrgsTool,
  listProjectsTool,
  kontenaListSchemasTool,
  kontenaGetSchemaTool,
  kontenaCreateSchemaTool,
  kontenaUpdateSchemaTool,
  kontenaDeleteSchemaTool,
  kontenaListEntriesTool,
  kontenaGetEntryTool,
  kontenaCreateEntryTool,
  kontenaUpdateEntryTool,
  kontenaDeleteEntryTool,
  kontenaPublishEntryTool,
  kontenaUnpublishEntryTool,
  formulirListFormsTool,
  formulirGetFormTool,
  formulirListSubmissionsTool,
  formulirGetSubmissionTool,
  berkasnaListAssetsTool,
  berkasnaGetAssetTool,
  // Datana — read
  datanaListCollectionsTool,
  datanaGetCollectionTool,
  datanaListRecordsTool,
  datanaGetRecordTool,
  // Datana — write
  datanaCreateCollectionTool,
  datanaUpdateCollectionTool,
  datanaCreateRecordTool,
  datanaUpdateRecordTool,
  datanaPublishRecordTool,
  datanaUnpublishRecordTool,
  datanaDeleteRecordTool,
] as ReadonlyArray<ToolDefinition<unknown>>

export const TOOLS_BY_NAME: ReadonlyMap<string, ToolDefinition<unknown>> = new Map(
  ALL_TOOLS.map((t) => [t.name, t]),
)

/** The tools of the given groups, in `ALL_TOOLS` order. */
export function toolsInGroups(
  groups: readonly ToolGroup[],
): ReadonlyArray<ToolDefinition<unknown>> {
  return ALL_TOOLS.filter((t) => groups.includes(t.group))
}
