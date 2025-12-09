import { initializeApp } from 'firebase/app';
import { getFirestore, collection, query, where, getDocs, updateDoc, doc } from 'firebase/firestore';

// Firebase configuration
const firebaseConfig = {
    apiKey: "AIzaSyC8JgWfxmuJ9sZV08Idd0WPMka_h1DbWV4",
    authDomain: "barkcard-w44.firebaseapp.com",
    projectId: "barkcard-w44",
    storageBucket: "barkcard-w44.appspot.com",
    messagingSenderId: "532927838149",
    appId: "1:532927838149:web:631e0da88a2d403baa9f38",
    measurementId: "G-0T3M8KZ7MJ"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

async function updateStudentTotals(studentId) {
    try {
        console.log("Looking for user with Student ID:", studentId);
        
        // First, get the user document reference
        const usersCol = collection(db, "tbl_User");
        const userQuery = query(usersCol, where("v_StudentId", "==", studentId));
        const userSnap = await getDocs(userQuery);
        
        if (userSnap.empty) {
            throw new Error(`No user found with Student ID: ${studentId}`);
        }

        const userDoc = userSnap.docs[0];
        console.log("Found user:", userDoc.data().v_UserEmail);
        
        const userRef = doc(db, "tbl_User", userDoc.id);

        // Get all transactions for this user
        const txCol = collection(db, "tbl_Transactions");
        const txQuery = query(txCol, where("v_UserId", "==", userDoc.id));
        const txSnap = await getDocs(txQuery);

        console.log(`Found ${txSnap.size} transactions`);

        // Calculate totals
        let totalIncome = 0;
        let totalExpenses = 0;

        txSnap.forEach(doc => {
            const tx = doc.data();
            const amount = Number(tx.v_Amount) || 0;
            
            if (tx.v_Type === "income" || amount > 0) {
                totalIncome += Math.max(0, amount);
            } else if (tx.v_Type === "expense" || amount < 0) {
                totalExpenses += Math.abs(amount);
            }
        });

        console.log("Calculated totals:", { totalIncome, totalExpenses });

        // Update the user document with the totals
        await updateDoc(userRef, {
            v_StudentTotalIncome: totalIncome,
            v_StudentTotalExpenses: totalExpenses
        });

        console.log("Successfully updated user document with new totals");

        return {
            success: true,
            totalIncome,
            totalExpenses,
            transactionCount: txSnap.size
        };
    } catch (error) {
        console.error("Error in updateStudentTotals:", error);
        return {
            success: false,
            error: error.message
        };
    }
}

async function main() {
    const STUDENT_ID = "2023-171177";
    
    try {
        console.log(`Starting update for student ${STUDENT_ID}...`);
        
        const result = await updateStudentTotals(STUDENT_ID);
        
        if (result.success) {
            console.log("Update successful!");
            console.log("Total Income:", result.totalIncome);
            console.log("Total Expenses:", result.totalExpenses);
            console.log("Transaction Count:", result.transactionCount);
        } else {
            console.error("Update failed:", result.error);
        }
    } catch (error) {
        console.error("Error in update process:", error);
    } finally {
        // Exit the process when done
        process.exit(0);
    }
}

// Run the update
main();