// 216 Unique Realistic Indian Hindu & Christian Player Profiles

const RAW_PLAYER_NAMES = [
  // Hindu Male (60)
  "Aarav Sharma", "Vivaan Verma", "Aditya Kulkarni", "Rohan Deshmukh", "Arjun Nair",
  "Siddharth Iyer", "Pranav Joshi", "Karthik Reddy", "Nikhil Patel", "Rahul Mehta",
  "Abhishek Gupta", "Varun Malhotra", "Gaurav Tiwari", "Ankit Mishra", "Saurabh Pandey",
  "Manish Agarwal", "Deepak Chauhan", "Harshvardhan Singh", "Rajat Saxena", "Yashwant Rao",
  "Mayank Trivedi", "Kunal Kapoor", "Devansh Bhatt", "Tarun Bansal", "Piyush Dubey",
  "Rishabh Choudhary", "Mohit Jain", "Sachin Pawar", "Omkar Shinde", "Akshay Gokhale",
  "Naveen Shetty", "Pradeep Menon", "Rajesh Pillai", "Suresh Hegde", "Mahesh Kamath",
  "Ganesh Bhat", "Santosh Naidu", "Ramesh Yadav", "Dinesh Thakur", "Manoj Srivastava",
  "Vivek Sinha", "Alok Banerjee", "Subham Chatterjee", "Ritwik Mukherjee", "Soumya Ghosh",
  "Arindam Sen", "Dipankar Das", "Pankaj Bose", "Tanmay Roy", "Chirag Shah",
  "Parth Desai", "Darshan Parekh", "Jayesh Solanki", "Bhavesh Rathod", "Hemant Chavan",
  "Amol Patil", "Swapnil Jadhav", "Tejas Sawant", "Vishal More", "Pratik Bhosale",

  // Hindu Female (56)
  "Ananya Sharma", "Priya Nair", "Sneha Kulkarni", "Kavya Reddy", "Divya Iyer",
  "Pooja Deshmukh", "Neha Patel", "Shreya Verma", "Kriti Malhotra", "Riya Gupta",
  "Tanvi Joshi", "Aditi Mehta", "Swati Mishra", "Pallavi Tiwari", "Megha Agarwal",
  "Nandini Rao", "Roshni Chauhan", "Sakshi Singh", "Komal Saxena", "Bhavna Trivedi",
  "Ritika Kapoor", "Ishita Bhatt", "Simran Bansal", "Aarti Dubey", "Priyanka Choudhary",
  "Vaishali Pawar", "Ashwini Shinde", "Madhuri Gokhale", "Deepika Shetty", "Lakshmi Menon",
  "Gayatri Pillai", "Revathi Hegde", "Sowmya Kamath", "Pavithra Bhat", "Harini Naidu",
  "Sunita Yadav", "Rekha Thakur", "Kavita Srivastava", "Shilpa Sinha", "Anjali Banerjee",
  "Debjani Chatterjee", "Rupsa Mukherjee", "Moumita Ghosh", "Sanchita Sen", "Arpita Das",
  "Payel Bose", "Trisha Roy", "Kinjal Shah", "Foram Desai", "Riddhi Parekh",
  "Hetal Solanki", "Krupa Rathod", "Sonali Chavan", "Rupali Patil", "Prajakta Jadhav",
  "Sayali Sawant",

  // Christian Male (50)
  "Kevin D'Souza", "Joshua Fernandes", "Aaron Pereira", "Ryan Rodrigues", "Ethan Lobo",
  "Nathan Pinto", "Brandon Sequeira", "Gavin Mascarenhas", "Darren Alvares", "Sheldon Rebello",
  "Clement Noronha", "Melvin Crasta", "Noel Braganza", "Terence Saldanha", "Derrick D'Mello",
  "Kenneth Vaz", "Trevor Gomes", "Glen Tauro", "Leslie Coutinho", "Cedric Quadros",
  "Thomas Mathew", "Joseph George", "Samuel Kurian", "Daniel Varghese", "Philip Abraham",
  "Jacob Chacko", "Paul Zachariah", "Andrew Simon", "David Cherian", "Peter Koshy",
  "Stephen Antony", "John Sebastian", "Mathew Oommen", "Luke Alexander", "Mark Emmanuel",
  "Joel Benjamin", "Victor Solomon", "Christopher Francis", "Michael Xavier", "Anthony Dominic",
  "Martin Lawrence", "Vincent Augustine", "Jude Patrick", "Cyril Edward", "Raymond Charles",
  "Albert Victor", "Ronald Joseph", "Austin Rozario", "Felix Monteiro", "Lionel D'Costa",

  // Christian Female (50)
  "Maria Fernandes", "Sharon D'Souza", "Rachel Lobo", "Rebecca Pereira", "Sarah Rodrigues",
  "Hannah Pinto", "Abigail Sequeira", "Grace Mascarenhas", "Naomi Alvares", "Esther Rebello",
  "Chloe Noronha", "Melissa Crasta", "Natasha Braganza", "Michelle Saldanha", "Jessica D'Mello",
  "Stephanie Vaz", "Andrea Gomes", "Vanessa Tauro", "Christine Coutinho", "Brenda Quadros",
  "Mary Mathew", "Anna George", "Elizabeth Kurian", "Susan Varghese", "Miriam Abraham",
  "Martha Chacko", "Lydia Zachariah", "Ruth Simon", "Leah Cherian", "Deborah Koshy",
  "Teresa Antony", "Catherine Sebastian", "Rose Oommen", "Clara Alexander", "Monica Emmanuel",
  "Joanna Benjamin", "Evelyn Solomon", "Sophia Francis", "Angela Xavier", "Veronica Dominic",
  "Cecilia Lawrence", "Irene Augustine", "Josephine Patrick", "Caroline Edward", "Stella Charles",
  "Patricia Rozario", "Brenda Monteiro", "Sonia D'Costa", "Diana Nazareth", "Fiona Mendes",
];

const CITIES = [
  "Mumbai", "Pune", "Bengaluru", "Kochi", "Goa", "Chennai", "Hyderabad", "Delhi",
  "Kolkata", "Ahmedabad", "Mangaluru", "Jaipur", "Nagpur", "Indore", "Surat",
  "Thiruvananthapuram", "Nashik", "Coimbatore", "Lucknow", "Chandigarh", "Mysuru", "Bhopal"
];

const AVATAR_GRADIENTS = [
  "from-rose-500 to-red-700",
  "from-amber-400 to-orange-600",
  "from-emerald-500 to-teal-700",
  "from-sky-500 to-blue-700",
  "from-violet-500 to-purple-700",
  "from-fuchsia-500 to-pink-700",
  "from-cyan-500 to-indigo-700",
  "from-lime-500 to-green-700",
];

const TIERS = ["Bronze", "Silver", "Gold", "Platinum", "Diamond", "Master"];

function getInitials(fullName) {
  const parts = fullName.split(" ");
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || "")).toUpperCase();
}

export const ONLINE_PLAYERS_POOL = RAW_PLAYER_NAMES.map((name, idx) => {
  const seed = (idx + 1) * 37;
  const rating = 1150 + ((seed * 19) % 1450);
  const wins = 24 + ((seed * 13) % 860);
  const tierIndex = Math.min(TIERS.length - 1, Math.floor((rating - 1150) / 245));
  return {
    id: `gk-plr-${1001 + idx}`,
    name,
    shortName: name.split(" ")[0],
    initials: getInitials(name),
    city: CITIES[seed % CITIES.length],
    avatarColor: AVATAR_GRADIENTS[idx % AVATAR_GRADIENTS.length],
    rating,
    wins,
    tier: TIERS[tierIndex],
    skillLevel: 0.55 + ((seed % 40) / 100), // 0.55 to 0.94 natural skill variation
  };
});

// Pick unique opponents smoothly for any table size
export function pickLiveOpponents(count = 3, excludeIds = []) {
  const available = ONLINE_PLAYERS_POOL.filter((p) => !excludeIds.includes(p.id));
  const shuffled = [...available];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, count);
}

// Simulated live active count per game (always realistic & dynamic)
export function getLivePlayerCount(baseCount) {
  const hourFactor = new Date().getHours();
  const peakBoost = hourFactor >= 18 || hourFactor <= 1 ? 1.35 : 0.95;
  const jitter = Math.floor(Math.random() * 48) - 24;
  return Math.max(120, Math.round(baseCount * peakBoost + jitter));
}
