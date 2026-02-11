"use client";

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { AiChatWidget as ReactAiChatWidget } from "@krystalnaroo/ai-chat-react";

const NoSSRAiChatWidget = dynamic(() => Promise.resolve(ReactAiChatWidget), {

export function AiChatWidget(props) {
  return <ReactAiChatWidget {...props} />;
}
