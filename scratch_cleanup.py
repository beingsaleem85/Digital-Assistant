import re

filepath = r"d:\OneDrive\Desktop\Anti Gravity\Digital Assistant\window.js"
with open(filepath, "r", encoding="utf-8") as f:
    content = f.read()

# Remove EmailJS Initialization
content = re.sub(r"// EmailJS Initialization.*?emailjs\.init\(.*?\);\n", "", content, flags=re.DOTALL)

# Remove elements related to email and google auth
lines = content.split('\n')
new_lines = []
for line in lines:
    if "forgotPinBtn" in line or "emailVerification" in line or "verifyingEmailSpan" in line or "emailCodeError" in line or "submitEmailCodeBtn" in line or "cancelEmailVerificationBtn" in line:
        continue
    if "googleSigninBtn" in line or "googleSignoutBtn" in line or "googleSwitchBtn" in line or "profileCard" in line or "accountMenu" in line or "googleSigninContainer" in line or "googleProfileContainer" in line or "userAvatar" in line or "userName =" in line or "userEmail =" in line:
        continue
    if "let isGoogleLoggedIn" in line or "let currentUserProfile" in line or "let generatedCode" in line:
        continue
    if "isGoogleLoggedIn = result.isSyncEnabled" in line:
        continue
    if "checkAuthState();" in line:
        continue
    if "setupPinInputs('email-code-group');" in line:
        continue
    new_lines.append(line)

content = "\n".join(new_lines)

# Replace getStorage() with chrome.storage.local
content = re.sub(r"function getStorage\(\) \{.*?return isGoogleLoggedIn \? chrome\.storage\.sync : chrome\.storage\.local;\n\s*\}", "function getStorage() { return chrome.storage.local; }", content, flags=re.DOTALL)

# Remove Google Auth Section entirely
content = re.sub(r"// -+\s*// GOOGLE AUTH\s*// -+.*?// -+\s*// EMAIL VERIFICATION & PIN FLOW\s*// -+", "// -------------------------------------------------------------\n    // PIN FLOW\n    // -------------------------------------------------------------", content, flags=re.DOTALL)

# Replace PIN Flow section with a simpler one that doesn't need email verification
pin_flow_replacement = """
    function showPinSetupModal() {
        clearPinInputs('setup-pin-group');
        clearPinInputs('setup-pin-confirm-group');
        document.getElementById('setup-pin-error').style.display = 'none';
        document.getElementById('pin-setup-title').textContent = pinVerificationAction === 'reset' ? 'Reset PIN' : 'Setup PIN';
        document.getElementById('pin-setup-modal').classList.remove('hidden');
        setTimeout(() => document.querySelector('#setup-pin-group .pin-box').focus(), 10);
    }

    if (createPinBtn) {
        createPinBtn.addEventListener('click', () => {
            pinVerificationAction = 'create';
            showPinSetupModal();
        });
    }

    const changePinBtn = document.getElementById('change-pin-btn');
    if (changePinBtn) {
        changePinBtn.addEventListener('click', () => {
            requirePin(() => {
                pinVerificationAction = 'reset';
                showPinSetupModal();
            });
        });
    }

    function startPinCreationFlow() {
        showPinSetupModal();
    }
});
"""

content = re.sub(r"function startPinCreationFlow\(\) \{.*\n\}\);\n$", pin_flow_replacement, content, flags=re.DOTALL)

with open(filepath, "w", encoding="utf-8") as f:
    f.write(content)

print("Done")
