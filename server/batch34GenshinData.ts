import { records } from "../content/guideDefinitions_batch34";
import { BATCH34_CHARACTER_METADATA } from "../content/characterBatch34";
import { projectGuideRegistry } from "./content/guides";
const guides = projectGuideRegistry(records, "BATCH34_GENSHIN_CHARACTERS");
export const BATCH34_GENSHIN_CHARACTERS = Object.fromEntries(
  Object.entries(BATCH34_CHARACTER_METADATA).map(([id, entry]) => [
    id,
    { ...entry, guide: guides[id] },
  ])
);
