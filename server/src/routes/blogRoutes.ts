import BlogController from "../controllers/BlogController";
import END_POINTS from "../models/endpoints";
import { Router } from "express";

const blogRouter = Router();

blogRouter.get(END_POINTS.BLOG.POSTS, BlogController.listPosts);
blogRouter.get(END_POINTS.BLOG.POST, BlogController.getPost);

export default blogRouter;
