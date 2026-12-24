// Temporary source of business details. Moves to the database-managed site settings later.
export const business = {
  name: "Owoahene Motors",
  tagline: "Driven by Excellence",
  owner: "Prince Owoahene",
  location: "Patasi Mango Down, Kumasi, Ghana",
  // As listed on Google Maps; the plus code pins the exact spot.
  mapPlace: "OWOAHENE MOTORS, M9V3+8MQ, Kumasi",
  phones: ["0244291114", "0260867482"],
  whatsapp: "0244291114", // TO CONFIRM: which number receives WhatsApp
  timezone: "Africa/Accra",
  currency: "GHS",
} as const;
