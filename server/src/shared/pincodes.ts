// Which states a PIN code can belong to, by its first two digits. Wide on
// purpose: it is there to catch a wrong state (which would put the wrong tax on
// the invoice), not to turn away a real address near a border.
const BY_PREFIX: Record<string, string> = {
  "11": "07 06 09",
  "12": "06 07 04 03",
  "13": "06 04 03",
  "14": "03 04",
  "15": "03 06",
  "16": "04 03 06",
  "17": "02 03 06",
  "18": "01 02 03",
  "19": "01 38",
  ...each("20 21 22 23 24 25 26 27 28", "09 05"),
  ...each("30 31 32 33 34", "08"),
  ...each("36 37 38 39", "24 26"),
  ...each("40 41 42 43 44", "27 30 26"),
  ...each("45 46 47 48 49", "23 22"),
  ...each("50 51 52 53", "36 37 34"),
  ...each("56 57 58 59", "29"),
  ...each("60 61 62 63 64", "33 34"),
  ...each("67 68 69", "32 31 34"),
  ...each("70 71 72 73 74", "19 11 35"),
  ...each("75 76 77", "21"),
  "78": "18 17",
  "79": "12 13 14 15 16 17 18",
  ...each("80 81 82 83 84 85", "10 20"),
};

function each(prefixes: string, states: string): Record<string, string> {
  return Object.fromEntries(prefixes.split(" ").map((p) => [p, states]));
}

export function pinMatchesState(pincode: string, stateCode: string): boolean {
  if (pincode.startsWith("9")) return true; // Army post offices.
  return BY_PREFIX[pincode.slice(0, 2)]?.split(" ").includes(stateCode) ?? false;
}
