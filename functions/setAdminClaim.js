import { getAuth } from 'firebase-admin/auth';

/**
 * Sets admin claim for the admin user
 * Run this once when setting up the admin account
 */
export const setAdminClaim = async () => {
  try {
    const auth = getAuth();
    
    // Get user by email
    const user = await auth.getUserByEmail('barkcard.adm1n@gmail.com');
    
    // Set admin custom claim
    await auth.setCustomUserClaims(user.uid, {
      admin: true
    });
    
    console.log(`Successfully set admin claim for user ${user.email}`);
    return true;
  } catch (error) {
    console.error('Error setting admin claim:', error);
    throw error;
  }
};