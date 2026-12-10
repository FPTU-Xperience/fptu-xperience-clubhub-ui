import { Bold, Heading2, Italic, List, ListOrdered } from 'lucide-react';
import { createEditorNode, readRichText, writeRichText } from './editorial-rich-text';

const richTextCommands = [
    ['In đậm', Bold, 'bold'],
    ['In nghiêng', Italic, 'italic'],
    ['Tiêu đề', Heading2, 'formatBlock', 'h3'],
    ['Danh sách', List, 'insertUnorderedList'],
    ['Danh sách đánh số', ListOrdered, 'insertOrderedList'],
];

export function RichTextToolbar({ onCommand, disabled }) {
    return <div className="editorial-tools" role="group" aria-label="Định dạng nội dung">
        {richTextCommands.map(([label, Icon, action, value]) => (
            <button key={action} type="button" aria-label={label} title={label} disabled={disabled}
                onMouseDown={(event) => event.preventDefault()} onClick={() => onCommand(action, value)}>
                <Icon size={17} aria-hidden="true" />
            </button>
        ))}
    </div>;
}

export function pasteRichText(clipboard, command) {
    const html = clipboard.getData('text/html');
    if (html) {
        const template = document.createElement('template');
        template.innerHTML = html;
        const container = document.createElement('div');
        container.append(...readRichText(writeRichText(template.content)).filter((node) => !node.file).map(createEditorNode));
        if (container.textContent.trim()) {
            command('insertHTML', container.innerHTML);
            return;
        }
    }
    command('insertText', clipboard.getData('text/plain'));
}
