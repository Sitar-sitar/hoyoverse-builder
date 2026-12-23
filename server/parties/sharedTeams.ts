import { teams as batch31Teams } from "../../content/teamBatch31";
import { teams as batch33Teams } from "../../content/teamBatch33";
import { teams as batch35Teams } from "../../content/teamBatch35";
import { teams as batch32Teams } from "../../content/teamBatch32";
import {BATCH29_TEAMS} from "./batch29Teams";
import {BATCH30_TEAMS} from "./batch30Teams";
import { BATCH34_TEAMS } from "./batch34Teams";
import { teams } from "../../content/teamBatch23";
import { projectTeams } from "../content/teams";
import { BATCH27_TEAMS } from "./batch27Teams";
import { BATCH24_TEAMS } from "./batch24Teams";
import { BATCH25_TEAMS } from "./batch25Teams";
import { BATCH26_TEAMS } from "./batch26Teams";
import { BATCH28_TEAMS } from "./batch28Teams";
export const SHARED_TEAMS = [
  ...BATCH27_TEAMS,
  ...BATCH24_TEAMS,
  ...BATCH25_TEAMS,
  ...BATCH26_TEAMS,
  ...BATCH28_TEAMS, ...BATCH29_TEAMS, ...BATCH30_TEAMS,
  ...projectTeams(batch31Teams),
  ...projectTeams(batch32Teams),
  ...projectTeams(batch33Teams),
  ...projectTeams(batch35Teams),
  ...BATCH34_TEAMS,
  ...projectTeams(teams),
];
