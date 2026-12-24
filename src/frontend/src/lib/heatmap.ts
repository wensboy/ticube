/**
 * heatmapScale is the green that practice heat cells and their legends share.
 *
 * The palette carries no chart green - every chart token is a grey step - so the colour is spelled out here, once,
 * rather than repeated at each call site.
 */
export const heatmapScale = '#3fb950'

/**
 * heatmapOrangeScale is the orange base tone used by the question bank practice heatmaps. The heatmap component
 * turns it into a light-to-strong scale through its opacity levels, so only the colour prop changes.
 */
export const heatmapOrangeScale = '#ffb900'
