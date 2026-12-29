// axes: [cool(-1)..warm(1), deep(-1)..light(1), soft(-1)..bright(1)]
const colors = (text) => text.split(',').map((item) => {
  const [hex, ...name] = item.trim().split(' ');
  return { hex: `#${hex}`, name: name.join(' ') };
});

export const FAMILIES = {
  Spring: 'Warm and light. Clear colors with a yellow base bring your skin to life.',
  Summer: 'Cool and light. Gentle colors with a blue base keep your skin looking even.',
  Autumn: 'Warm and deep. Earthy, spiced colors bring out the gold in your skin.',
  Winter: 'Cool and deep. Strong, clean colors and real contrast suit your features.',
};

export const SEASONS = [
  {
    id: 'light-spring', family: 'Spring', name: 'Light Spring', axes: [0.5, 0.85, 0.3], opposite: 'deep-winter',
    summary: 'The lightest Spring. Fresh, sunny tints work better than heavy dark colors.',
    palette: colors('F7E7C6 cream, F9C9A7 light peach, F6A58E soft coral, F28C8C salmon, F7DC82 butter yellow, BFDD9B leaf green, 93D3BF warm mint, 8FCBE6 sky blue, B9B2E0 warm lavender, C8A27C light camel'),
    makeup: 'Peach or soft coral lip tint, apricot blush, champagne eyeshadow.',
    hair: 'Honey brown or light golden brown.', metal: 'Light gold',
  },
  {
    id: 'true-spring', family: 'Spring', name: 'True Spring', axes: [1, 0.3, 0.5], opposite: 'true-winter',
    summary: 'The warmest Spring. Sunny, yellow-based colors are your strongest.',
    palette: colors('FFF0CF ivory, FFB27A apricot, FF7F5C coral, E8523F tomato red, FFC93C sunflower, 9CCB4A apple green, 2FB79B turquoise, 2F9FD0 lagoon blue, 7A6FC4 iris, B9793F caramel'),
    makeup: 'Coral or orange-red lipstick, peach blush, gold and caramel eyeshadow.',
    hair: 'Caramel, copper, or golden brown.', metal: 'Yellow gold',
  },
  {
    id: 'bright-spring', family: 'Spring', name: 'Bright Spring', axes: [0.4, 0.1, 1], opposite: 'soft-summer',
    summary: 'The clearest Spring. Vivid colors with a hint of warmth match your contrast.',
    palette: colors('FFF8E7 ivory white, FF6F61 bright coral, F0356B watermelon, E3262E poppy red, FFD21F warm lemon, 6CC644 fresh green, 00B5A5 bright teal, 0093D6 azure, 6A4FC1 bright violet, 3A3532 warm charcoal'),
    makeup: 'Watermelon or poppy red lipstick, coral blush, defined eyeliner.',
    hair: 'Glossy warm dark brown or brown-black.', metal: 'Polished gold',
  },
  {
    id: 'light-summer', family: 'Summer', name: 'Light Summer', axes: [-0.5, 0.85, -0.3], opposite: 'deep-autumn',
    summary: 'The lightest Summer. Blue-based pastels keep your face looking clear.',
    palette: colors('F3F1EE soft white, F4CBD6 powder pink, E9A3B7 light rose, D9768F light raspberry, F4EDB0 pale yellow, B4DACB cool mint, A2D0E2 soft ice blue, 8FB0DB periwinkle, C3B3DC lavender, A8A9B4 dove grey'),
    makeup: 'Rose lip tint, cool pink blush, light mauve eyeshadow.',
    hair: 'Light ash brown or milk-tea brown.', metal: 'Silver and pale rose gold',
  },
  {
    id: 'true-summer', family: 'Summer', name: 'True Summer', axes: [-1, 0.3, -0.4], opposite: 'true-autumn',
    summary: 'The coolest Summer. Blue-based colors of medium strength blend with your skin.',
    palette: colors('EEF0F2 cool white, E6A9BF rose pink, CF6A8E deep rose, B03A5B raspberry, F1E9A8 pale lemon, 7FB9A4 sea green, 6FA8CF cool sky blue, 4A6FA5 denim blue, 9583BD wisteria, 5C6675 blue grey'),
    makeup: 'Rose or soft berry lipstick, cool pink blush, taupe eyeshadow.',
    hair: 'Ash brown or soft black.', metal: 'Silver',
  },
  {
    id: 'soft-summer', family: 'Summer', name: 'Soft Summer', axes: [-0.4, 0, -1], opposite: 'bright-spring',
    summary: 'The softest Summer. Colours muted with grey sit better than vivid ones.',
    palette: colors('E7E3E0 pearl grey, D8AEB5 dusty pink, B97A88 dusty rose, 8C4A5C soft burgundy, DDD3A6 pale khaki, 8FAA9B sage, 7FA0AE dusty blue, 5F7690 slate blue, 8E7F9F smoky purple, 716A6B cool taupe'),
    makeup: 'Mauve or dusty rose lipstick, dusty pink blush, matte taupe eyeshadow.',
    hair: 'Medium ash brown.', metal: 'Brushed silver and rose gold',
  },
  {
    id: 'soft-autumn', family: 'Autumn', name: 'Soft Autumn', axes: [0.4, 0, -1], opposite: 'bright-winter',
    summary: 'The softest Autumn. Muted earth tones look natural and smooth on you.',
    palette: colors('EFE3CF oatmeal, E0B08F dusty peach, C98168 light terracotta, A8564A soft brick, D9B96A light mustard, A3A777 light olive, 7F9A82 warm sage, 6D9391 dusty teal, 8B6B7D soft plum, 9A7B5F light cinnamon'),
    makeup: 'Peach nude or light terracotta lipstick, muted apricot blush, warm brown eyeshadow.',
    hair: 'Hazelnut or dark caramel brown.', metal: 'Brushed gold',
  },
  {
    id: 'true-autumn', family: 'Autumn', name: 'True Autumn', axes: [1, -0.3, -0.4], opposite: 'true-summer',
    summary: 'The warmest Autumn. Spice and dry-leaf colors are your strongest.',
    palette: colors('F0DDB8 warm cream, E0935A pumpkin, C65D2E terracotta, 9E3323 brick red, D79B21 mustard, 7D7F2E olive, 4C6B3C moss green, 1F6F6B teal, 6B3A4A warm plum, 6F4524 wood brown'),
    makeup: 'Brick or terracotta lipstick, deep peach blush, bronze eyeshadow.',
    hair: 'Reddish brown, auburn, or warm dark brown.', metal: 'Antique gold and bronze',
  },
  {
    id: 'deep-autumn', family: 'Autumn', name: 'Deep Autumn', axes: [0.5, -0.85, -0.1], opposite: 'light-summer',
    summary: 'The deepest Autumn. Rich, dark, warm colors balance your features.',
    palette: colors('F2E4CC warm ivory, D9773A burnt orange, B5402A rust, 7C1F24 maroon, C98A1B old gold, 5D6124 dark olive, 2F4F35 forest green, 0F5257 deep teal, 4D2A43 aubergine, 3D2619 espresso'),
    makeup: 'Maroon or dark brick lipstick, terracotta blush, dark bronze eyeshadow.',
    hair: 'Espresso brown or brown-black.', metal: 'Antique gold',
  },
  {
    id: 'deep-winter', family: 'Winter', name: 'Deep Winter', axes: [-0.5, -0.85, 0.2], opposite: 'light-spring',
    summary: 'The deepest Winter. Dark, blue-based colors sharpen your features.',
    palette: colors('F7F8FA clean white, F2C9D8 icy pink, C2185B deep magenta, 9B1031 cherry red, 6E1238 burgundy, 0B5D4B deep emerald, 0A6A7D cool teal, 1E3A8A sapphire, 4A2470 deep purple, 17181C black'),
    makeup: 'Dark berry or cherry red lipstick, plum blush, black eyeliner.',
    hair: 'Natural black or very dark brown.', metal: 'Silver and white gold',
  },
  {
    id: 'true-winter', family: 'Winter', name: 'True Winter', axes: [-1, -0.3, 0.5], opposite: 'true-spring',
    summary: 'The coolest Winter. Pure blue-based colors, black, and white are your strongest.',
    palette: colors('FFFFFF pure white, F4D3E1 icy pink, E0218A fuchsia, C8102E blue red, F2EE7B icy lemon, 00875A emerald, 0085B8 cerulean, 1F3FA8 royal blue, 5B2A91 royal purple, 101114 black'),
    makeup: 'Blue-red or fuchsia lipstick, cool pink blush, black eyeliner.',
    hair: 'Black or blue-black.', metal: 'Silver and platinum',
  },
  {
    id: 'bright-winter', family: 'Winter', name: 'Bright Winter', axes: [-0.4, 0.1, 1], opposite: 'soft-autumn',
    summary: 'The clearest Winter. Electric, cool colors match your contrast.',
    palette: colors('FFFFFF pure white, FF4F9A hot pink, E6006F magenta, D9042B bright red, FFE93B lemon, 00A86B bright green, 00A9CE turquoise blue, 0057D9 cobalt, 7A2BD0 electric purple, 15161A black'),
    makeup: 'Fuchsia or bright red lipstick, vivid pink blush, defined eyeliner.',
    hair: 'Glossy black or very dark brown.', metal: 'Polished silver',
  },
];

export const seasonById = (id) => SEASONS.find((s) => s.id === id);
