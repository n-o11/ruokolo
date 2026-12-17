export const lifestyleCategories = [
  {
    "id": "food",
    "name": "Food & Drinks",
    "interest": "food",
    "icon": "apple"
  },
  {
    "id": "meals",
    "name": "Eating Habits",
    "interest": "eating",
    "icon": "utensils"
  },
  {
    "id": "substances",
    "name": "Alcohol, Nicotine & Other Substances",
    "interest": "consumption",
    "icon": "wine"
  },
  {
    "id": "medication",
    "name": "Medication & Supplements",
    "interest": "medication",
    "icon": "pill"
  },
  {
    "id": "lifestyle",
    "name": "Physical Activity",
    "interest": "movement",
    "icon": "footprints"
  },
  {
    "id": "sleep",
    "name": "Sleep & Rest",
    "interest": "sleep",
    "icon": "bed-double"
  },
  {
    "id": "digital",
    "name": "Digital Habits",
    "interest": "digital",
    "icon": "smartphone"
  },
  {
    "id": "connection",
    "name": "Connection & Intimacy",
    "interest": "connection",
    "icon": "hand-heart"
  },
  {
    "id": "social",
    "name": "Daily Life & Social Contact",
    "interest": "social",
    "icon": "users"
  },
  {
    "id": "weather",
    "name": "Environmental Factors",
    "interest": "context",
    "icon": "cloud-sun"
  },
  {
    "id": "travel",
    "name": "Travel",
    "interest": "travel",
    "icon": "plane"
  }
] as const;
export const categories=[{id:'symptoms',name:'Physical wellbeing'},{id:'mental',name:'Mental wellbeing'},{id:'menstruation',name:'Menstruation'},...lifestyleCategories.map(({id,name})=>({id,name})),{id:'abstinence',name:'Abstinence'}];
