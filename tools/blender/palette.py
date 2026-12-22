# miniGhost · tools/blender/palette.py
# Flat PBR palette shared by the hero models. No image textures are used.
# color / emission are sRGB hex (converted to linear when Blender materials are built).

PALETTE = {
    # --- forged metal + cloth (armor) ---
    "iron":          {"color": "#4d5560", "metallic": 0.85, "roughness": 0.42},
    "iron_dark":     {"color": "#2b3038", "metallic": 0.78, "roughness": 0.50},
    "iron_light":    {"color": "#747d89", "metallic": 0.82, "roughness": 0.36},
    "steel":         {"color": "#a4acb8", "metallic": 0.95, "roughness": 0.27},
    "brass":         {"color": "#b88c4c", "metallic": 0.90, "roughness": 0.34},
    "brass_dark":    {"color": "#7b5d34", "metallic": 0.85, "roughness": 0.46},
    "leather":       {"color": "#4d3124", "metallic": 0.0,  "roughness": 0.80},
    "crimson":       {"color": "#6d2029", "metallic": 0.0,  "roughness": 0.90},
    "crimson_dark":  {"color": "#43161d", "metallic": 0.0,  "roughness": 0.95},
    "ember":         {"color": "#ffd08a", "metallic": 0.0,  "roughness": 0.4, "emission": "#ff8c2e", "emission_strength": 3.0},
    "blood_gem":     {"color": "#8f1f2b", "metallic": 0.2,  "roughness": 0.25, "emission": "#6a1018", "emission_strength": 0.6},
    "void":          {"color": "#07080b", "metallic": 0.0,  "roughness": 0.95},

    # --- weathered stone (gargoyle) ---
    "stone":         {"color": "#6b7175", "metallic": 0.0,  "roughness": 0.93},
    "stone_dark":    {"color": "#454b50", "metallic": 0.0,  "roughness": 0.96},
    "stone_light":   {"color": "#8d918f", "metallic": 0.0,  "roughness": 0.90},
    "stone_wing":    {"color": "#565d65", "metallic": 0.05, "roughness": 0.92},
    "moss":          {"color": "#69744c", "metallic": 0.0,  "roughness": 0.95},
    "gargoyle_ember": {"color": "#ffc368", "metallic": 0.0, "roughness": 0.4, "emission": "#ff8a2a", "emission_strength": 3.6},
    "gargoyle_dark": {"color": "#171a1d", "metallic": 0.0,  "roughness": 0.85},

    # --- marble + dark pedestal (bust) ---
    "marble":        {"color": "#d8d0c1", "metallic": 0.0,  "roughness": 0.42},
    "marble_light":  {"color": "#ece5d9", "metallic": 0.0,  "roughness": 0.36},
    "marble_shadow": {"color": "#a79e90", "metallic": 0.0,  "roughness": 0.52},
    "marble_hair":   {"color": "#8e8478", "metallic": 0.0,  "roughness": 0.56},
    "marble_lip":    {"color": "#c2b2a3", "metallic": 0.0,  "roughness": 0.48},
    "plinth":        {"color": "#30323a", "metallic": 0.10, "roughness": 0.54},
    "plinth_edge":   {"color": "#4c4f59", "metallic": 0.18, "roughness": 0.44},
    "plinth_dark":   {"color": "#1d1f25", "metallic": 0.10, "roughness": 0.62},

    # --- owl ---
    "feather_dark":  {"color": "#2c2737", "metallic": 0.12, "roughness": 0.68},
    "feather_mid":   {"color": "#40374f", "metallic": 0.18, "roughness": 0.58},
    "feather_wing":  {"color": "#3b3650", "metallic": 0.26, "roughness": 0.52},
    "owl_chest":     {"color": "#9b876d", "metallic": 0.0,  "roughness": 0.85},
    "owl_chest_dark": {"color": "#6d5c4b", "metallic": 0.0, "roughness": 0.86},
    "owl_face":      {"color": "#dac8a8", "metallic": 0.0,  "roughness": 0.80},
    "owl_eye_dark":  {"color": "#1c1512", "metallic": 0.0,  "roughness": 0.35},
    "owl_iris":      {"color": "#ffbd57", "metallic": 0.0,  "roughness": 0.28, "emission": "#ff9026", "emission_strength": 3.6},
    "owl_pupil":     {"color": "#0b0908", "metallic": 0.0,  "roughness": 0.25},
    "owl_glint":     {"color": "#fff4d6", "metallic": 0.0,  "roughness": 0.2, "emission": "#ffe7b0", "emission_strength": 2.2},
    "owl_beak":      {"color": "#c79d57", "metallic": 0.25, "roughness": 0.45},
    "owl_feet":      {"color": "#b88e4c", "metallic": 0.15, "roughness": 0.55},

    # --- raven ---
    "raven_black":   {"color": "#252938", "metallic": 0.35, "roughness": 0.42},
    "raven_blue":    {"color": "#3a4a77", "metallic": 0.68, "roughness": 0.30},
    "raven_wing":    {"color": "#2c344f", "metallic": 0.56, "roughness": 0.36},
    "raven_beak":    {"color": "#373a48", "metallic": 0.50, "roughness": 0.36},
    "raven_eye":     {"color": "#ff985c", "metallic": 0.0,  "roughness": 0.3, "emission": "#ff5424", "emission_strength": 4.2},
    "bark":          {"color": "#4b3629", "metallic": 0.0,  "roughness": 0.90},
    "bark_light":    {"color": "#66503c", "metallic": 0.0,  "roughness": 0.88},
    "raven_moss":    {"color": "#5b6744", "metallic": 0.0,  "roughness": 0.95},
}
