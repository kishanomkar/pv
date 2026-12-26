require("dotenv").config();

const imagekit =
  require("./config/imagekit");


const testImageKit = async () => {

  try {

    console.log(
      "ImageKit configuration loaded."
    );

    console.log(
      "Public Key:",
      process.env.IMAGEKIT_PUBLIC_KEY
        ? "Present"
        : "Missing"
    );

    console.log(
      "Private Key:",
      process.env.IMAGEKIT_PRIVATE_KEY
        ? "Present"
        : "Missing"
    );

    console.log(
      "URL Endpoint:",
      process.env.IMAGEKIT_URL_ENDPOINT
        ? "Present"
        : "Missing"
    );

  } catch (error) {

    console.error(
      "ImageKit test failed:",
      error
    );

  }

};


testImageKit();