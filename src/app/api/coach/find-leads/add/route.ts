import { NextResponse } from "next/server";
import { requireFindLeadsAccess, findLeadsErrorResponse } from "@/lib/aleads/access";
import { poolRecordsForPeople } from "@/lib/aleads/server";
import {
  copyMatchingPoolItemsOntoList,
  createCoachAudienceList,
  ensureCoachPool,
  isLeadListUuid,
  listItemCapForKind,
  loadOwnedLeadList,
  recountLeadListItems,
} from "@/lib/leadLists/audienceLists";
import { insertPoolRecords } from "@/lib/googleMaps/flushPlacesToPool";
import { poolIdentityKey } from "@/lib/pool/identity";

export const maxDuration = 60;

const MAX_PER_ADD = 500;

/** Put Find Leads people on Contacts, and on a list if one is picked or named. */
export async function POST(request: Request) {
  const access = await requireFindLeadsAccess(request);
  if (!access.ok) return access.response;

  const body = (await request.json().catch(() => ({}))) as {
    ids?: unknown;
    list_id?: unknown;
    list_name?: unknown;
  };
  const ids = Array.isArray(body.ids)
    ? [...new Set(body.ids.filter((id): id is string => typeof id === "string" && id.length > 0))]
    : [];
  if (!ids.length) return NextResponse.json({ error: "Pick some people first." }, { status: 400 });
  if (ids.length > MAX_PER_ADD) {
    return NextResponse.json({ error: `Add up to ${MAX_PER_ADD} at a time.` }, { status: 400 });
  }

  try {
    const records = await poolRecordsForPeople(access.coachId, ids);
    if (!records.length) {
      return NextResponse.json({ error: "Search again, then add them." }, { status: 400 });
    }

    const pool = await ensureCoachPool(access.coachId);
    let targetListId: string | null = null;
    let targetListName: string | null = null;
    const requestedName = typeof body.list_name === "string" ? body.list_name.trim().slice(0, 120) : "";
    const requestedId =
      typeof body.list_id === "string" && isLeadListUuid(body.list_id) ? body.list_id : null;
    if (requestedName) {
      const created = await createCoachAudienceList({
        coachId: access.coachId,
        name: requestedName,
        source: "a_leads",
        filters: { from_pool_import: true },
      });
      targetListId = created.id;
      targetListName = created.name;
    } else if (requestedId && requestedId !== pool.id) {
      const owned = await loadOwnedLeadList(access.coachId, requestedId);
      if (!owned || owned.kind === "blacklist") {
        return NextResponse.json({ error: "List not found." }, { status: 404 });
      }
      targetListId = owned.id;
      targetListName = owned.name;
    }

    const result = await insertPoolRecords({
      coachId: access.coachId,
      listId: pool.id,
      records,
      cap: listItemCapForKind("pool"),
      touchExisting: true,
    });

    if (targetListId) {
      await copyMatchingPoolItemsOntoList({
        coachId: access.coachId,
        targetListId,
        identityKeys: records
          .map((record) => poolIdentityKey(record))
          .filter((key): key is string => Boolean(key)),
      });
    }
    await recountLeadListItems(pool.id);

    return NextResponse.json({
      added: result.added,
      skipped: result.skipped,
      blacklisted: result.blacklisted,
      targetListId,
      targetListName,
    });
  } catch (e) {
    return findLeadsErrorResponse(e, "Couldn't add them to Contacts.");
  }
}
