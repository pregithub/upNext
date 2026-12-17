#!/bin/bash
# Deploy to Vercel

echo "Deploying miaoda-api to Vercel..."

cd /Users/jetson/orca/workspaces/aiEdu/demoday/api

if command -v vercel &> /dev/null; then
  vercel --prod
else
  echo "Vercel CLI not found. Please install it first:"
  echo "  npm i -g vercel"
  echo ""
  echo "Or manually deploy:"
  echo "  1. Go to https://vercel.com"
  echo "  2. Import this project"
  echo "  3. Deploy"
  echo ""
  echo "After deployment, update MIAODA_API in app.js with your API URL"
fi