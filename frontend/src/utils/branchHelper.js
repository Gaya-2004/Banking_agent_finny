/**
 * Resolve branch details (branch name, IFSC) deterministically based on user city.
 * @param {string} city 
 * @returns {{ branch: string, ifsc: string }}
 */
export const getBranchDetails = (city) => {
  const norm = (city || '').trim().toLowerCase();
  if (norm.includes('chennai')) {
    return { branch: 'Chennai Main Branch', ifsc: 'FINN000CH01' };
  } else if (norm.includes('bangalore') || norm.includes('bengaluru')) {
    return { branch: 'Bengaluru MG Road Branch', ifsc: 'FINN000BL01' };
  } else if (norm.includes('mumbai')) {
    return { branch: 'Mumbai Fort Branch', ifsc: 'FINN000MU01' };
  } else if (norm.includes('delhi')) {
    return { branch: 'Connaught Place Branch', ifsc: 'FINN000DL01' };
  } else if (norm.includes('hyderabad')) {
    return { branch: 'Hyderabad Gachibowli Branch', ifsc: 'FINN000HY01' };
  }
  return { branch: 'Udupi Head Branch', ifsc: 'FINN000UD01' };
};
