const cloudinary = require("cloudinary").v2;

const credentials = {
    cloud_name:process.env.CLOUDINARY_CLOUD_NAME,
    api_key:process.env.CLOUDINARY_API_KEY,
    api_secret:process.env.CLOUDINARY_API_SECRET
};

function isCloudinaryConfigured() {
    return Object.values(credentials).every((value) => typeof value === "string" && value.trim().length > 0);
}

if (isCloudinaryConfigured()) {
    cloudinary.config(credentials);
}

function uploadProfileImage(buffer) {
    return new Promise((resolve,reject) => {
        const stream = cloudinary.uploader.upload_stream({
            folder:"nutrify/profile-avatars",
            resource_type:"image",
            transformation:[{
                width:512,
                height:512,
                crop:"fill",
                gravity:"auto",
                quality:"auto",
                fetch_format:"auto"
            }]
        },(error,result) => {
            if (error) return reject(error);
            if (!result?.secure_url || !result.public_id) {
                return reject(new Error("Cloudinary did not return a usable image"));
            }
            resolve({url:result.secure_url,publicId:result.public_id});
        });

        stream.end(buffer);
    });
}

function deleteProfileImage(publicId) {
    return cloudinary.uploader.destroy(publicId,{resource_type:"image"});
}

function uploadBlogMedia(buffer, resourceType) {
    return new Promise((resolve,reject) => {
        const options = {
            folder:"nutrify/community-posts",
            resource_type:resourceType
        };
        if (resourceType === "image") {
            options.transformation = [{width:1600,height:1600,crop:"limit",quality:"auto",fetch_format:"auto"}];
        }

        const stream = cloudinary.uploader.upload_stream(options,(error,result) => {
            if (error) return reject(error);
            if (!result?.secure_url || !result.public_id) {
                return reject(new Error("Cloudinary did not return usable post media"));
            }
            resolve({
                url:result.secure_url,
                publicId:result.public_id,
                resourceType:result.resource_type,
                format:result.format || "",
                width:result.width || null,
                height:result.height || null,
                duration:result.duration || null
            });
        });

        stream.end(buffer);
    });
}

function deleteBlogMedia(media) {
    return cloudinary.uploader.destroy(media.publicId,{resource_type:media.resourceType});
}

module.exports = {
    deleteBlogMedia,
    deleteProfileImage,
    isCloudinaryConfigured,
    uploadBlogMedia,
    uploadProfileImage
};
