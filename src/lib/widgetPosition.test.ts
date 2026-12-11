import assert from 'node:assert/strict';
import test from 'node:test';
import { computeStackedBottomOffset } from './widgetPosition';

test('computeStackedBottomOffset keeps baseBottom when corner is clear', () => {
  const result = computeStackedBottomOffset({
    baseBottom: 20,
    position: 'bottom-right',
    viewportWidth: 1440,
    viewportHeight: 900,
    obstacles: [],
  });
  assert.equal(result, 20);
});

test('computeStackedBottomOffset elevates launcher above bottom-right WhatsApp icon', () => {
  // 56x56 WhatsApp button positioned at bottom: 20px; right: 20px on 1440x900
  const result = computeStackedBottomOffset({
    baseBottom: 20,
    position: 'bottom-right',
    viewportWidth: 1440,
    viewportHeight: 900,
    obstacles: [
      {
        left: 1364,
        right: 1420,
        top: 824,
        bottom: 880,
        width: 56,
        height: 56,
      },
    ],
  });
  // (900 - 824) + 12 = 88px
  assert.equal(result, 88);
});

test('computeStackedBottomOffset ignores opposite-corner icons and wide cookie banners', () => {
  const result = computeStackedBottomOffset({
    baseBottom: 20,
    position: 'bottom-right',
    viewportWidth: 1440,
    viewportHeight: 900,
    obstacles: [
      // Bottom-left icon should not affect bottom-right widget
      {
        left: 20,
        right: 76,
        top: 824,
        bottom: 880,
        width: 56,
        height: 56,
      },
      // Wide cookie banner across bottom should be ignored
      {
        left: 200,
        right: 1420,
        top: 810,
        bottom: 890,
        width: 1220,
        height: 80,
      },
    ],
  });
  assert.equal(result, 20);
});

test('computeStackedBottomOffset elevates bottom-left launcher above left-corner icons and ignores right-corner icons', () => {
  const result = computeStackedBottomOffset({
    baseBottom: 20,
    position: 'bottom-left',
    viewportWidth: 1440,
    viewportHeight: 900,
    obstacles: [
      {
        left: 20,
        right: 76,
        top: 824,
        bottom: 880,
        width: 56,
        height: 56,
      },
      {
        left: 1364,
        right: 1420,
        top: 800,
        bottom: 880,
        width: 56,
        height: 80,
      },
    ],
  });
  assert.equal(result, 88);
});
