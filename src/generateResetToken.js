import { addDoc, collection, Timestamp, query, where, getDocs, doc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';

// Generate a secure random token
const generateToken = () => {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return Array.from(array, byte => byte.toString(16).padStart(2, '0')).join('');
};

const ADMIN_EMAIL = 'barkcard.adm1n@gmail.com';

export const generateResetToken = async (studentId, email) => {
  try {
    // Check if it's a student email
    if (!email.toLowerCase().endsWith('@student-nudasma.online')) {
      throw new Error('Password reset is only available for student accounts');
    }

    // Double check it's not the admin email
    if (email.toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
      throw new Error('Cannot reset administrator password');
    }

    // Generate a unique token
    const token = generateToken();
    
    // Create a reset token document
    const tokenDoc = {
      studentId,
      email,
      token,
      created: Timestamp.now(),
      expires: Timestamp.fromMillis(Date.now() + 3600000), // 1 hour expiry
      used: false
    };

    // Add to Firestore
    await addDoc(collection(db, 'password_reset_tokens'), tokenDoc);

    // Generate reset link (update with your actual domain)
    const resetLink = `${window.location.origin}/reset-password?token=${token}`;
    return { resetLink, token };
  } catch (error) {
    console.error('Error generating reset token:', error);
    throw error;
  }
};

// Verify if a token is valid
export const verifyResetToken = async (token) => {
  const tokensRef = collection(db, 'password_reset_tokens');
  const q = query(tokensRef, where('token', '==', token), where('used', '==', false));
  const snapshot = await getDocs(q);

  if (snapshot.empty) {
    throw new Error('Invalid or expired token');
  }

  const tokenDoc = snapshot.docs[0];
  const data = tokenDoc.data();

  // Check if token is expired
  if (data.expires.toMillis() < Date.now()) {
    throw new Error('Token has expired');
  }

  return {
    tokenId: tokenDoc.id,
    ...data
  };
};

// Mark a token as used
export const markTokenUsed = async (tokenId) => {
  const tokenRef = doc(db, 'password_reset_tokens', tokenId);
  await updateDoc(tokenRef, { used: true });
};
