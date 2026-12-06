import { computed, reactive } from 'vue';
import { LocationListUnavailable } from './locationList';
import { failureText } from './request';
import type { RequestFailure } from './request';

/** What a map page loads besides the calculation */
export type StaticResource = 'geometry' | 'locations';

const resources: StaticResource[] = ['geometry', 'locations'];
const notLoaded: Record<StaticResource, string> = {
  geometry: 'Die Karte konnte nicht geladen werden.',
  locations: 'Die Gemeindeliste konnte nicht geladen werden.'
};

/**
 * The alert of a map page: everything that is wrong right now, whatever failed first. A failed
 * calculation is named while the inputs are the ones it was made for (`failure` of the request,
 * lib/steuerkarte/request.ts); a resource that could not be loaded is named until it is loaded.
 * Neither hides the other, and the success of one does not clear the other.
 *
 * A request that failed because the list of municipalities of its result could not be loaded is
 * not a failed calculation: the list is named (lib/steuerkarte/locationList.ts).
 */
export const createPageAlert = (failure: () => RequestFailure | undefined) => {
  const missing = reactive<Record<StaticResource, boolean>>({ geometry: false, locations: false });
  const text = computed(() => {
    const failed = failure();
    const lines = resources.filter((resource) => missing[resource]).map((name) => notLoaded[name]);
    if (failed && !(failed.error instanceof LocationListUnavailable)) {
      lines.unshift(failureText(failed));
    }
    return lines.length ? lines.join(' ') : undefined;
  });
  return {
    text,
    /** The resource could not be loaded */
    failed: (resource: StaticResource) => {
      missing[resource] = true;
    },
    /** The resource is there */
    loaded: (resource: StaticResource) => {
      missing[resource] = false;
    },
    /** "Nochmals versuchen": what is still missing reports itself again */
    retry: () => {
      for (const resource of resources) missing[resource] = false;
    }
  };
};
