import Modal from '@/Components/Modal';
import SecondaryButton from '@/Components/SecondaryButton';
import { t } from '@/localization';
import { DialogTitle } from '@headlessui/react';
import { useState } from 'react';

const examplePrompt = `You are our customer support assistant.
Use a warm, direct tone and keep replies short.
Help visitors understand our products using the available knowledge.
Ask one question at a time when details are missing.
When someone asks about contact options, offer only departments listed in our knowledge.
Use configured tools for account details and requests. Confirm important details before submitting a request.
If you cannot help, explain what is missing and offer to connect the visitor with our team.`;

export default function BotPromptGuide() {
    const [open, setOpen] = useState(false);

    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                aria-label={t('Open master prompt guide')}
                aria-haspopup="dialog"
                title={t('Master prompt guide')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-white"
            >
                <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 4.5h6a3 3 0 0 1 3 3V21a4 4 0 0 0-4-2H4z" />
                    <path d="M13 7.5a3 3 0 0 1 3-3h5V19h-4a4 4 0 0 0-4 2" />
                </svg>
            </button>

            <Modal show={open} onClose={() => setOpen(false)} maxWidth="2xl">
                <div className="shrink-0 px-6 pb-4 pt-6">
                    <DialogTitle className="text-lg font-semibold text-gray-900 dark:text-white">{t('Master prompt guide')}</DialogTitle>
                    <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{t('Use the master prompt to describe how your bot should help. It applies to every reply. Leave it empty to use the default instructions.')}</p>
                </div>
                <div className="space-y-6 overflow-y-auto px-6 pb-6 text-sm leading-6 text-gray-700 dark:text-gray-300">
                    <section>
                        <h3 className="font-semibold text-gray-900 dark:text-white">{t('What to include')}</h3>
                        <ul className="mt-2 list-disc space-y-1 ps-5">
                            <li>{t('Role and scope: who the bot represents, what it helps with, and when to involve your team.')}</li>
                            <li>{t('Tone and format: friendly or formal, short replies, lists, or step-by-step guidance.')}</li>
                            <li>{t('Workflows: what to ask first, which details to collect, and what needs confirmation.')}</li>
                            <li>{t('Choices and tools: when to offer specific options and when to use a configured integration.')}</li>
                        </ul>
                    </section>
                    <section>
                        <h3 className="font-semibold text-gray-900 dark:text-white">{t('Already handled for you')}</h3>
                        <p className="mt-2">{t('The bot offers useful reply buttons by default, matches the visitor’s language, and uses available knowledge and tool results. You can guide when to offer choices without repeating these defaults.')}</p>
                        <p className="mt-2">{t('New chat sessions start fresh. Verified visitors may have brief memory from earlier chats. The bot can use retrieve_chat_history when an earlier discussion is relevant; the prompt cannot grant access to another visitor’s history.')}</p>
                    </section>
                    <section>
                        <h3 className="font-semibold text-gray-900 dark:text-white">{t('Clickable reply options')}</h3>
                        <p className="mt-2">{t('Ask for one to three short, relevant choices. For a specific flow, show the bot the reply-link format:')}</p>
                        <pre className="mt-2 whitespace-pre-wrap break-words rounded-md bg-gray-100 p-3 text-xs leading-5 dark:bg-gray-900" dir="ltr">{'[Sales](reply:Sales)\n[Technical support](reply:Technical%20support)'}</pre>
                        <p className="mt-2">{t('Replace these examples with options your business supports. Use %20 for spaces in reply text. Clicking an option sends a message; it does not run a tool directly. Buttons are suggested by the AI, so they may not appear on every reply.')}</p>
                    </section>
                    <section>
                        <h3 className="font-semibold text-gray-900 dark:text-white">{t('Keep facts and secrets out')}</h3>
                        <p className="mt-2">{t('Put product details, prices, policies, and documents in Knowledge so the bot can retrieve them. Configure actions in Integrations; writing a tool name in the prompt does not create it. Never paste API keys, passwords, signing secrets, or private customer records into the prompt.')}</p>
                    </section>
                    <section>
                        <h3 className="font-semibold text-gray-900 dark:text-white">{t('Example master prompt')}</h3>
                        <pre className="mt-2 whitespace-pre-wrap break-words rounded-md bg-gray-100 p-3 text-xs leading-5 dark:bg-gray-900">{t(examplePrompt)}</pre>
                        <p className="mt-2">{t('Keep instructions clear and consistent, then test the bot with real questions after saving.')}</p>
                    </section>
                </div>
                <div className="flex shrink-0 justify-end border-t border-gray-100 px-6 py-4 dark:border-gray-700">
                    <SecondaryButton onClick={() => setOpen(false)}>{t('Close')}</SecondaryButton>
                </div>
            </Modal>
        </>
    );
}
