# CASE: serializers for related data
from rest_framework import serializers

from .models import Comment, Post, Tag


class CommentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Comment
        fields = ["id", "name", "body", "created"]


class PostSerializer(serializers.ModelSerializer):
    # read: author's username instead of the id (source= follows the relation)
    author_name = serializers.CharField(source="author.username", read_only=True, default=None)
    # tags as names ["django", "react"] instead of ids; new names are created on save
    tags = serializers.ListField(child=serializers.CharField(max_length=30), required=False, write_only=True)
    # computed in the view's queryset with .annotate(), see views.py
    comment_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Post
        fields = ["id", "title", "body", "status", "author", "author_name", "tags", "comment_count", "created", "updated"]
        extra_kwargs = {"author": {"write_only": True}}

    def to_representation(self, post):
        data = super().to_representation(post)
        data["tags"] = [t.name for t in post.tags.all()]  # uses the prefetch from the view
        return data

    def validate_tags(self, names):
        # trim, lowercase, drop blanks and duplicates, keep order
        return list(dict.fromkeys(n.strip().lower() for n in names if n.strip()))[:10]

    def _set_tags(self, post, names):
        if names is not None:
            post.tags.set([Tag.objects.get_or_create(name=n)[0] for n in names])

    def create(self, data):
        names = data.pop("tags", None)
        post = super().create(data)
        self._set_tags(post, names)
        return post

    def update(self, post, data):
        names = data.pop("tags", None)
        post = super().update(post, data)
        self._set_tags(post, names)
        return post


class PostDetailSerializer(PostSerializer):
    # nested: the detail page gets the comments inline, the list stays light
    comments = CommentSerializer(many=True, read_only=True)

    class Meta(PostSerializer.Meta):
        fields = PostSerializer.Meta.fields + ["comments"]


class TagSerializer(serializers.ModelSerializer):
    class Meta:
        model = Tag
        fields = ["id", "name"]
