import React from 'react';
import { ChatContainer } from '../components/chat/ChatContainer';
import { MessageList } from '../components/chat/MessageList';
import { MessageInput } from '../components/chat/MessageInput';

export interface ChatPageProps {
  // TODO: 定义页面props
}

export const ChatPage: React.FC<ChatPageProps> = () => {
  return (
    <div className="chat-page">
      <ChatContainer>
        <MessageList messages={[]} />
        <MessageInput />
      </ChatContainer>
    </div>
  );
};
