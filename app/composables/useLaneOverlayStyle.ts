import type { Ref } from "vue";
import type { Lane } from "~~/shared/utils/graph";
import {
  COLUMN_WIDTH,
  GENERATION_OFFSET,
  LANE_PADDING,
} from "~~/shared/utils/graph";

/** Left gutter the lane labels sit in — mirrors `ExecutionGraph.vue`'s own
 *  `LABEL_GUTTER`, which callers pass through for `vendorLabelStyle`. */
export function useLaneOverlayStyle(props: {
  viewport: Ref<{ x: number; y: number; zoom: number }>;
  labelGutter: number;
}) {
  const { viewport, labelGutter } = props;

  function phaseHeaderStyle(column: number) {
    return {
      left: `${viewport.value.x + column * COLUMN_WIDTH * viewport.value.zoom}px`,
    };
  }

  /**
   * Lane bands, not fixed rows — a lane carrying two superseded generations is
   * taller than a single-card row, so the rule and the label have to read the
   * lane's own geometry rather than multiply a constant.
   */
  function laneTop(lane: Lane) {
    const contentTop =
      lane.y - lane.generations * GENERATION_OFFSET - LANE_PADDING;
    return viewport.value.y + contentTop * viewport.value.zoom;
  }

  function rowRuleStyle(lane: Lane) {
    return { top: `${laneTop(lane) + lane.height * viewport.value.zoom}px` };
  }

  function vendorLabelStyle(lane: Lane) {
    return {
      top: `${laneTop(lane) + 4}px`,
      left: "8px",
      maxWidth: `${labelGutter - 24}px`,
    };
  }

  function laneHighlightStyle(lane: Lane) {
    return {
      top: `${laneTop(lane)}px`,
      height: `${lane.height * viewport.value.zoom}px`,
    };
  }

  return {
    phaseHeaderStyle,
    rowRuleStyle,
    vendorLabelStyle,
    laneHighlightStyle,
  };
}
