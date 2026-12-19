import type {TrackerDefinition} from './trackers';
// Shared unchanged definition of the tracker created by plant logging.
export const plantLogTrackerId='food:identified-plants';
export const plantLogTracker:TrackerDefinition={id:plantLogTrackerId,name:'Plants logged',groupId:'food',kind:'presence',enabled:false,pinned:false,archived:true,order:999};
