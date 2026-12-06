import { describe, expect, test } from 'vitest';
import { ref } from 'vue';
import { createPageAlert } from '../alert';
import type { RequestFailure } from '../request';

const CALCULATION = 'Die Berechnung ist gerade nicht erreichbar.';
const PREVIOUS = `${CALCULATION} Karte und Zahlen zeigen die letzte Berechnung.`;
const GEOMETRY = 'Die Karte konnte nicht geladen werden.';
const LOCATIONS = 'Die Gemeindeliste konnte nicht geladen werden.';
const error = new Error('503');

describe('the alert of a map page', () => {
  const page = () => {
    const failure = ref<RequestFailure>();
    return { failure, alert: createPageAlert(() => failure.value) };
  };

  test('nothing wrong: no alert', () => {
    expect(page().alert.text.value).toBeUndefined();
  });

  test('a load failure after a failed calculation is not hidden by it', () => {
    const { failure, alert } = page();
    failure.value = { previous: true, error };
    expect(alert.text.value).toBe(PREVIOUS);
    alert.failed('geometry');
    expect(alert.text.value).toBe(`${PREVIOUS} ${GEOMETRY}`);
    alert.failed('locations');
    expect(alert.text.value).toBe(`${PREVIOUS} ${GEOMETRY} ${LOCATIONS}`);
    // the other order gives the same alert
    const other = page();
    other.alert.failed('locations');
    other.alert.failed('geometry');
    other.failure.value = { previous: true, error };
    expect(other.alert.text.value).toBe(alert.text.value);
  });

  test('each message goes when its own cause is gone', () => {
    const { failure, alert } = page();
    failure.value = { previous: false, error };
    alert.failed('geometry');
    alert.failed('locations');
    expect(alert.text.value).toBe(`${CALCULATION} ${GEOMETRY} ${LOCATIONS}`);
    // the inputs changed, or their calculation succeeded: the resources are still missing
    failure.value = undefined;
    expect(alert.text.value).toBe(`${GEOMETRY} ${LOCATIONS}`);
    alert.loaded('locations');
    expect(alert.text.value).toBe(GEOMETRY);
    // a calculation that fails now does not hide what is missing
    failure.value = { previous: true, error };
    expect(alert.text.value).toBe(`${PREVIOUS} ${GEOMETRY}`);
    alert.loaded('geometry');
    expect(alert.text.value).toBe(PREVIOUS);
    failure.value = undefined;
    expect(alert.text.value).toBeUndefined();
  });

  test('"Nochmals versuchen": the resources report themselves again if they fail again', () => {
    const { failure, alert } = page();
    failure.value = { previous: true, error };
    alert.failed('geometry');
    alert.failed('locations');
    alert.retry();
    // the failure of the calculation belongs to the request (it goes when it is calculated again)
    expect(alert.text.value).toBe(PREVIOUS);
    alert.failed('geometry');
    expect(alert.text.value).toBe(`${PREVIOUS} ${GEOMETRY}`);
  });
});
