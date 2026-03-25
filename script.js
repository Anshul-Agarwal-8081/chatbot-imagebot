import { InferenceClient } from "https://esm.sh/@huggingface/inference";

document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const chatArea = document.getElementById('chatArea');
    const userInput = document.getElementById('userInput');
    const sendMessageBtn = document.getElementById('sendMessageBtn');
    
    // Vision Elements
    const visionArea = document.getElementById('visionArea');
    const imageInput = document.getElementById('imageInput');
    const generateImageBtn = document.getElementById('generateImageBtn');
    
    const settingsModal = document.getElementById('settingsModal');
    const openSettingsBtn = document.getElementById('openSettingsBtn');
    const closeSettingsBtn = document.getElementById('closeSettingsBtn');
    const saveConfigurationBtn = document.getElementById('saveConfigurationBtn');
    
    const hfTokenInput = document.getElementById('hfToken');
    const modelSelectInput = document.getElementById('modelSelect');

    let conversationHistory = [];

    // Configuration Loading
    function loadConfig() {
        const hfKey = localStorage.getItem('hfToken') || '';
        const model = localStorage.getItem('textModel') || 'deepseek-ai/DeepSeek-R1-Distill-Qwen-1.5B';
        
        hfTokenInput.value = hfKey;
        modelSelectInput.value = model;
        
        if (!hfKey) {
            openSettings();
        }
    }

    // Modal Logic
    function openSettings() {
        settingsModal.classList.add('active');
    }

    function closeSettings() {
        settingsModal.classList.remove('active');
    }

    openSettingsBtn.addEventListener('click', openSettings);
    closeSettingsBtn.addEventListener('click', closeSettings);
    
    saveConfigurationBtn.addEventListener('click', () => {
        localStorage.setItem('hfToken', hfTokenInput.value.trim());
        localStorage.setItem('textModel', modelSelectInput.value.trim() || 'deepseek-ai/DeepSeek-R1-Distill-Qwen-1.5B');
        closeSettings();
        
        // Show success notification in chat
        appendMessage('bot', 'Configuration saved successfully! How can I assist you today?');
    });

    // Auto-resize textareas
    function autoResize() {
        this.style.height = 'auto';
        this.style.height = (this.scrollHeight) + 'px';
        if (this.value.trim() === '') {
            this.style.height = 'auto';
        }
    }
    userInput.addEventListener('input', autoResize);
    imageInput.addEventListener('input', autoResize);

    // Enter to send Text
    userInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSendText();
        }
    });

    // Enter to send Image
    imageInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleGenerateImage();
        }
    });

    // Message Rendering Logic
    function appendMessage(role, content, isImage = false) {
        // Remove welcome message if present
        const welcome = document.querySelector('.welcome-message');
        if (welcome) welcome.remove();

        const msgDiv = document.createElement('div');
        msgDiv.classList.add('message', role);
        
        let avatarIcon = role === 'user' ? 'ph-user' : 'ph-fill ph-planet';
        
        let innerContent = '';
        if (isImage) {
            innerContent = `<img src="${content}" class="generated-image" alt="AI Generated Image" onload="scrollToBottom()">`;
        } else {
            // Escape HTML to prevent <think> blocks (DeepSeek) or JS injection from breaking UI
            let formattedContent = content.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
            
            // Format <think> blocks specifically for DeepSeek R1 models
            formattedContent = formattedContent.replace(/&lt;think&gt;/g, '<div class="think-block"><strong>Thinking Process:</strong><br><span class="think-text">');
            formattedContent = formattedContent.replace(/&lt;\/think&gt;/g, '</span></div>');
            
            // Very simple markdown-like formatting for bot (newlines to <br> and basic code blocks)
            formattedContent = formattedContent.replace(/\n/g, '<br>');
            // Basic bold
            formattedContent = formattedContent.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
            
            // Basic LaTeX formatting (like \boxed{})
            formattedContent = formattedContent.replace(/\\boxed{(.*?)}/g, '<span class="boxed-text">$1</span>');
            
            innerContent = `<div class="text-content">${formattedContent}</div>`;
        }

        msgDiv.innerHTML = `
            <div class="avatar">
                <i class="${avatarIcon}"></i>
            </div>
            <div class="msg-content">
                ${innerContent}
            </div>
        `;

        chatArea.appendChild(msgDiv);
        scrollToBottom();
    }

    function showTyping() {
        const msgDiv = document.createElement('div');
        msgDiv.classList.add('message', 'bot');
        msgDiv.id = 'typingIndicator';
        msgDiv.innerHTML = `
            <div class="avatar"><i class="ph-fill ph-planet"></i></div>
            <div class="msg-content">
                <div class="typing-indicator">
                    <div class="typing-dot"></div>
                    <div class="typing-dot"></div>
                    <div class="typing-dot"></div>
                </div>
            </div>
        `;
        chatArea.appendChild(msgDiv);
        scrollToBottom();
    }

    function hideTyping() {
        const indicator = document.getElementById('typingIndicator');
        if (indicator) indicator.remove();
    }

    function scrollToBottom() {
        chatArea.scrollTo({
            top: chatArea.scrollHeight,
            behavior: 'smooth'
        });
    }

    // API Integrations
    async function handleSendText() {
        const text = userInput.value.trim();
        if (!text) return;

        const hfToken = localStorage.getItem('hfToken');
        const model = localStorage.getItem('textModel') || 'deepseek-ai/DeepSeek-R1-Distill-Qwen-1.5B';

        if (!hfToken) {
            openSettings();
            alert('Please configure your Hugging Face Token first.');
            return;
        }

        // Clear input
        userInput.value = '';
        userInput.style.height = 'auto';

        // Add user message to UI
        appendMessage('user', text);

        // Update conversation history
        conversationHistory.push({ role: "user", content: text });
        
        showTyping();

        let cleanHfToken = hfToken.trim();
        if (cleanHfToken.toLowerCase().startsWith('bearer ')) {
            cleanHfToken = cleanHfToken.substring(7).trim();
        }

        try {
            const response = await fetch("https://router.huggingface.co/v1/chat/completions", {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${cleanHfToken}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    model: model,
                    messages: conversationHistory
                })
            });

            const result = await response.json();
            hideTyping();

            if (response.ok && result.choices && result.choices.length > 0) {
                const reply = result.choices[0].message.content;
                appendMessage('bot', reply);
                conversationHistory.push({ role: "assistant", content: reply });
            } else {
                console.error("API Error Response:", result);
                let errorMsg = result.error?.message || "Unknown API error occurred.";
                appendMessage('bot', `⚠️ Error: ${errorMsg}`);
            }
        } catch (error) {
            console.error("Network Error:", error);
            hideTyping();
            appendMessage('bot', `⚠️ Network error: Could not connect to the API. Please check your connection and API key.`);
        }
    }

    function appendVisionMessage(prompt, imageUrl, isError=false, errorMsg="") {
        const welcome = document.querySelector('#visionArea .welcome-message');
        if (welcome) welcome.remove();

        const msgDiv = document.createElement('div');
        msgDiv.classList.add('message', 'bot');
        msgDiv.style.flexDirection = 'column';
        msgDiv.style.alignSelf = 'center';
        msgDiv.style.maxWidth = '100%';
        msgDiv.style.width = '100%';

        let contentObj = '';
        if (isError) {
            contentObj = `<p style="color:var(--danger)">⚠️ ${errorMsg}</p>`;
        } else if (imageUrl) {
            contentObj = `<img src="${imageUrl}" class="generated-image" alt="${prompt}" onload="visionArea.scrollTo({top:visionArea.scrollHeight, behavior:'smooth'})" style="max-height:400px; object-fit:cover; width:100%;">`;
        } else {
            contentObj = `
                <div class="typing-indicator" style="justify-content:center; padding: 20px;">
                    <div class="typing-dot"></div>
                    <div class="typing-dot"></div>
                    <div class="typing-dot"></div>
                </div>
            `;
            msgDiv.id = 'visionTypingIndicator';
        }

        msgDiv.innerHTML = `
            <div class="msg-content" style="width:100%; border:1px solid rgba(255, 20, 147, 0.3);">
                <div style="font-size: 0.85rem; color: var(--text-secondary); margin-bottom: 8px; font-style: italic;">
                    <strong>Prompt:</strong> "${prompt}"
                </div>
                ${contentObj}
            </div>
        `;

        visionArea.appendChild(msgDiv);
        visionArea.scrollTo({top:visionArea.scrollHeight, behavior:'smooth'});
    }

    function hideVisionTyping() {
        const indicator = document.getElementById('visionTypingIndicator');
        if (indicator) indicator.remove();
    }

    async function handleGenerateImage() {
        const prompt = imageInput.value.trim();
        if (!prompt) {
            imageInput.focus();
            return;
        }

        const hfToken = localStorage.getItem('hfToken');
        if (!hfToken) {
            openSettings();
            alert('Please configure your Hugging Face Token first.');
            return;
        }

        imageInput.value = '';
        imageInput.style.height = 'auto';
        
        appendVisionMessage(prompt, null, false);

        let cleanHfToken = hfToken.trim();
        if (cleanHfToken.toLowerCase().startsWith('bearer ')) {
            cleanHfToken = cleanHfToken.substring(7).trim();
        }

        try {
            const client = new InferenceClient(cleanHfToken);
            
            // Using stabilityai model through hugging face inference client
            const blob = await client.textToImage({
                provider: "nscale",
                model: "stabilityai/stable-diffusion-xl-base-1.0",
                inputs: prompt,
                parameters: { num_inference_steps: 5 },
            });

            hideVisionTyping();
            
            // Create a local URL for the generated image blob
            const imageUrl = URL.createObjectURL(blob);
            appendVisionMessage(prompt, imageUrl, false);

        } catch (error) {
            console.error("Image Generation Error:", error);
            hideVisionTyping();
            
            if (error.message.includes('is currently loading')) {
                appendVisionMessage(prompt, null, true, `Model loading... Please try again in 30s.`);
            } else {
                appendVisionMessage(prompt, null, true, `Failed: ${error.message}`);
            }
        }
    }

    // Event Listeners
    sendMessageBtn.addEventListener('click', handleSendText);
    generateImageBtn.addEventListener('click', handleGenerateImage);

    // Initial check
    loadConfig();
});
