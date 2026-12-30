import mongoose from "mongoose";
import { z } from "zod";

import Conversation from "../models/Conversation.js";
import Message from "../models/Message.js";
import Product from "../models/Product.js";

import { getPusher, getChatChannel } from "../config/pusher.js";

// Validation schemas
const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/);

const conversationSchema = z.object({
  productId: objectIdSchema,
});

const messageSchema = z.object({
  text: z.string().trim().min(1).max(1000),
  clientMessageId: z.string().trim().min(1).max(100),
});

const readSchema = z.object({
  throughSequence: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
});

const authorizationSchema = z.object({
  socket_id: z.string().regex(/^\d+\.\d+$/),
  channel_name: z.string().regex(/^private-conversation-[a-f0-9]{24}$/),
});

const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(30),
  before: z.coerce
    .number()
    .int()
    .positive()
    .max(Number.MAX_SAFE_INTEGER)
    .optional(),
});

// Error helper
const createError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

// Validation helper
const validate = (schema, data) => {
  const result = schema.safeParse(data);

  if (!result.success) {
    throw createError(
      400,
      result.error.issues.map((issue) => issue.message).join(", ")
    );
  }

  return result.data;
};

// Check conversation membership
const findConversation = async (conversationId, userId, session = null) => {
  validate(objectIdSchema, conversationId);

  const query = Conversation.findOne({
    _id: conversationId,
    $or: [{ buyerId: userId }, { sellerId: userId }],
  });

  if (session) {
    query.session(session);
  }

  const conversation = await query;

  if (!conversation) {
    throw createError(404, "Conversation not found");
  }

  return conversation;
};

// Start conversation
export const createConversation = async (req, res, next) => {
  try {
    const { productId } = validate(conversationSchema, req.body);
    const userId = req.user._id;

    const existingConversation = await Conversation.findOne({
      productId,
      buyerId: userId,
    });

    if (existingConversation) {
      return res.status(200).json({
        success: true,
        data: existingConversation,
      });
    }

    const product = await Product.findOne({
      _id: productId,
      status: "active",
      stock: { $gt: 0 },
    });

    if (!product) {
      throw createError(404, "Product is not available");
    }

    if (product.sellerId.toString() === userId.toString()) {
      throw createError(400, "You cannot start a conversation with yourself");
    }

    const filter = {
      productId: product._id,
      buyerId: userId,
      sellerId: product.sellerId,
    };

    let conversation;

    try {
      conversation = await Conversation.findOneAndUpdate(
        filter,
        { $setOnInsert: filter },
        {
          returnDocument: "after",
          upsert: true,
          setDefaultsOnInsert: true,
          runValidators: true,
        }
      );
    } catch (error) {
      if (error.code !== 11000) {
        throw error;
      }

      conversation = await Conversation.findOne(filter);

      if (!conversation) {
        throw error;
      }
    }

    return res.status(200).json({
      success: true,
      message: "Conversation is ready",
      data: conversation,
    });
  } catch (error) {
    next(error);
  }
};

// Get logged-in user's conversations
export const getConversations = async (req, res, next) => {
  try {
    const userId = req.user._id;

    const filters = validate(
      z.object({
        page: z.coerce.number().int().min(1).max(1000).default(1),
        limit: z.coerce.number().int().min(1).max(50).default(20),
      }),
      req.query
    );

    const query = {
      $or: [{ buyerId: userId }, { sellerId: userId }],
    };

    const conversations = await Conversation.find(query)
      .populate("productId", "name images pricePaise status")
      .populate("buyerId", "firstName lastName profileImage")
      .populate("sellerId", "firstName lastName profileImage")
      .sort({ updatedAt: -1, _id: -1 })
      .skip((filters.page - 1) * filters.limit)
      .limit(filters.limit)
      .lean();

    const total = await Conversation.countDocuments(query);

    const data = conversations.map((conversation) => {
      const isBuyer =
        conversation.buyerId?._id?.toString() === userId.toString();

      return {
        ...conversation,
        otherParty: isBuyer ? conversation.sellerId : conversation.buyerId,
        unreadCount: isBuyer
          ? conversation.buyerUnread
          : conversation.sellerUnread,
        channel: getChatChannel(conversation._id.toString()),
      };
    });

    return res.status(200).json({
      success: true,
      data,
      pagination: {
        page: filters.page,
        limit: filters.limit,
        total,
        totalPages: Math.ceil(total / filters.limit),
      },
    });
  } catch (error) {
    next(error);
  }
};

// Get chat history
export const getMessages = async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    await findConversation(conversationId, req.user._id);

    const { limit, before } = validate(paginationSchema, req.query);
    const filter = { conversationId };

    if (before !== undefined) {
      filter.sequence = { $lt: before };
    }

    const messages = await Message.find(filter)
      .sort({ sequence: -1 })
      .limit(limit + 1)
      .lean();

    const hasMore = messages.length > limit;
    const page = messages.slice(0, limit);
    const nextBefore =
      hasMore && page.length ? page[page.length - 1].sequence : null;

    return res.status(200).json({
      success: true,
      data: page.reverse(),
      pagination: {
        hasMore,
        nextBefore,
      },
    });
  } catch (error) {
    next(error);
  }
};

// Send message
export const sendMessage = async (req, res, next) => {
  let session;

  try {
    const { conversationId } = req.params;
    const senderId = req.user._id;
    const { text, clientMessageId } = validate(messageSchema, req.body);

    await findConversation(conversationId, senderId);

    const messageFilter = {
      conversationId,
      senderId,
      clientMessageId,
    };

    session = await mongoose.startSession();
    let result;

    try {
      result = await session.withTransaction(async () => {
        const conversation = await findConversation(
          conversationId,
          senderId,
          session
        );

        const existingMessage =
          await Message.findOne(messageFilter).session(session);

        if (existingMessage) {
          if (existingMessage.text !== text) {
            throw createError(
              409,
              "Message ID already used with different text"
            );
          }

          return {
            message: existingMessage,
            created: false,
          };
        }

        const isBuyer =
          conversation.buyerId.toString() === senderId.toString();
        const unreadField = isBuyer ? "sellerUnread" : "buyerUnread";

        const updatedConversation = await Conversation.findOneAndUpdate(
          { _id: conversation._id },
          {
            $set: {
              lastMessage: text,
              lastMessageAt: new Date(),
            },
            $inc: {
              lastSequence: 1,
              [unreadField]: 1,
            },
          },
          {
            returnDocument: "after",
            session,
          }
        );

        const [message] = await Message.create(
          [
            {
              conversationId,
              senderId,
              text,
              clientMessageId,
              sequence: updatedConversation.lastSequence,
            },
          ],
          { session }
        );

        return {
          message,
          created: true,
        };
      });
    } catch (error) {
      if (error.code !== 11000) {
        throw error;
      }

      const existingMessage = await Message.findOne(messageFilter);

      if (!existingMessage) {
        throw error;
      }

      if (existingMessage.text !== text) {
        throw createError(409, "Message ID already used with different text");
      }

      result = {
        message: existingMessage,
        created: false,
      };
    }

    // Publish event only after database commit
    let realtimePublished = false;

    if (result.created) {
      const pusher = getPusher();

      if (pusher) {
        try {
          await pusher.trigger(getChatChannel(conversationId), "message-new", {
            conversationId,
            messageId: result.message._id.toString(),
            senderId: senderId.toString(),
            sequence: result.message.sequence,
          });

          realtimePublished = true;
        } catch (error) {
          console.error("Pusher event failed:", error.name);
        }
      }
    }

    return res.status(result.created ? 201 : 200).json({
      success: true,
      message: result.created
        ? "Message sent successfully"
        : "Message already saved",
      realtimePublished,
      data: result.message,
    });
  } catch (error) {
    next(error);
  } finally {
    if (session) {
      await session.endSession();
    }
  }
};

// Mark messages as read
export const markAsRead = async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    const { throughSequence } = validate(readSchema, req.body);
    const userId = req.user._id;

    const conversation = await findConversation(conversationId, userId);

    const isBuyer = conversation.buyerId.toString() === userId.toString();
    const unreadField = isBuyer ? "buyerUnread" : "sellerUnread";

    const updated = await Conversation.findOneAndUpdate(
      {
        _id: conversation._id,
        lastSequence: throughSequence,
      },
      { $set: { [unreadField]: 0 } },
      {
        returnDocument: "after",
        timestamps: false,
      }
    );

    if (!updated) {
      throw createError(
        409,
        "Chat has changed. Refresh messages and try again"
      );
    }

    return res.status(200).json({
      success: true,
      message: "Messages marked as read",
      unreadCount: 0,
    });
  } catch (error) {
    next(error);
  }
};

// Authorize private Pusher channel
export const authorizeChannel = async (req, res, next) => {
  try {
    const { socket_id, channel_name } = validate(authorizationSchema, req.body);

    const conversationId = channel_name.replace("private-conversation-", "");
    await findConversation(conversationId, req.user._id);

    const pusher = getPusher();

    if (!pusher) {
      throw createError(503, "Real-time messaging is not configured");
    }

    const authorization = pusher.authorizeChannel(socket_id, channel_name);
    return res.status(200).json(authorization);
  } catch (error) {
    next(error);
  }
};