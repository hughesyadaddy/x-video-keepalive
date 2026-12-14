// Video-call hosts (shared list in src/shared/settings.js). Default off unless the user enables this site in the popup.
export {
  CONFERENCE_HOSTS,
  conferenceHostMatch,
} from '../shared/settings.js';

import { conferenceHostMatch } from '../shared/settings.js';

const host = () => {
  try {
    return location.hostname.toLowerCase();
  } catch (_) {
    return '';
  }
};

export const onConference = conferenceHostMatch(host());

export const CONFERENCE_EXCLUDE_MATCHES = [];